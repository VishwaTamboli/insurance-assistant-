import { readdir, readFile } from 'node:fs/promises';
import { pool } from './pool.ts';
import { EMBEDDING_DIMENSIONS, embedChunks, initializeEmbeddings, shouldUseLocalEmbeddings } from '../llm/embeddings.ts';
import { chunkPdfPages } from '../ingestion/chunk.ts';
import { extractPdfText } from '../ingestion/pdf-text.ts';
import { listActiveDocuments, type SourceDocument } from '../ingestion/policy-file.ts';
import { verifiedRelationships } from '../ingestion/relationships.ts';
import { assertEmbeddingDimensions, shouldSkipStoredDocument, type StoredDocumentIdentity } from '../ingestion/ingest-utils.ts';
import { APPROVED_PDF_SOURCES, listApprovedProductDocuments } from '../retrieval/product-document.ts';

const PLACEHOLDER_VECTOR_JSON = JSON.stringify([1, ...Array<number>(EMBEDDING_DIMENSIONS - 1).fill(0)]);
const CHUNK_INSERT_BATCH_SIZE = 50;

let bootstrapPromise: Promise<void> | null = null;
let bootstrapReady = false;
let bootstrapError: string | null = null;

export function getBootstrapStatus(): { ready: boolean; error: string | null } {
  return { ready: bootstrapReady, error: bootstrapError };
}

function sanitizeError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : null;
  const message = error instanceof Error ? error.message : String(error);
  const cleaned = message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-url]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return code ? `${code}: ${cleaned}` : cleaned;
}

/**
 * Ensures the connected Postgres database has the full real-document schema and all
 * approved policy PDFs ingested. Fast no-op when already migrated and seeded.
 */
export function ensureDatabaseReady(): Promise<void> {
  if (bootstrapReady) return Promise.resolve();
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapError = null;
  bootstrapPromise = runBootstrap()
    .then(() => {
      bootstrapReady = true;
      bootstrapError = null;
    })
    .catch((error: unknown) => {
      bootstrapError = sanitizeError(error);
      bootstrapPromise = null; // allow retry on the next request
      throw error;
    });

  return bootstrapPromise;
}

async function runBootstrap(): Promise<void> {
  // Fast path: already migrated and seeded (e.g., local Docker or subsequent Render restarts).
  try {
    const existing = await listApprovedProductDocuments();
    if (existing.length >= APPROVED_PDF_SOURCES.length) {
      console.log(`[bootstrap] database ready (${existing.length} approved PDFs)`);
      return;
    }
    console.log(`[bootstrap] found ${existing.length}/${APPROVED_PDF_SOURCES.length} approved PDFs; running migrations and seed...`);
  } catch (error) {
    console.log('[bootstrap] schema check failed, running migrations:', sanitizeError(error));
  }

  await runMigrations();

  const afterMigrations = await listApprovedProductDocuments();
  if (afterMigrations.length >= APPROVED_PDF_SOURCES.length) {
    console.log(`[bootstrap] database ready after migrations (${afterMigrations.length} approved PDFs)`);
    return;
  }

  await seedApprovedPdfs();
}

async function runMigrations(): Promise<void> {
  const sqlDir = new URL('../../sql/', import.meta.url);
  const files = (await readdir(sqlDir)).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, sqlDir), 'utf8');
    console.log(`[bootstrap] applying migration ${file}...`);
    await pool.query(sql);
  }
}

async function seedApprovedPdfs(): Promise<void> {
  const documents = await listActiveDocuments();
  const relationships = verifiedRelationships(documents);
  const wordings = documents.filter((doc) => doc.documentType === 'POLICY_WORDING');
  const cisDocs = documents.filter((doc) => doc.documentType === 'CUSTOMER_INFORMATION_SHEET');

  const useEmbeddings = shouldUseLocalEmbeddings();
  if (useEmbeddings) {
    await initializeEmbeddings();
  } else {
    console.log('[bootstrap] seeding PDFs in keyword-search mode (placeholder vectors to stay within low RAM)');
  }

  for (const document of [...wordings, ...cisDocs]) {
    const stored = await findStored(document);
    if (shouldSkipStoredDocument(document, stored)) {
      console.log(`[bootstrap] ${document.sourceFilename}: unchanged, skipped`);
      continue;
    }

    const extracted = await extractPdfText(document.path);
    const chunks = await chunkPdfPages(extracted.pageTexts);
    let vectorJsons: string[];
    if (useEmbeddings) {
      const vectors = await embedChunks(chunks.map((chunk) => chunk.content));
      assertEmbeddingDimensions(vectors);
      vectorJsons = vectors.map((vector) => JSON.stringify(vector));
    } else {
      vectorJsons = chunks.map(() => PLACEHOLDER_VECTOR_JSON);
    }

    const relationship = relationships.find((item) => item.cisFilename === document.sourceFilename);
    await storeDocument(document, extracted.pages, chunks, vectorJsons, relationship?.wordingFilename ?? null);
    console.log(`[bootstrap] seeded ${document.sourceFilename} (${chunks.length} chunks)`);
  }
}

async function findStored(document: SourceDocument): Promise<StoredDocumentIdentity | null> {
  const { rows } = await pool.query<StoredDocumentIdentity>(
    `SELECT id, document_type AS "documentType", source_filename AS "sourceFilename", content_hash AS "contentHash"
       FROM public.policy_documents
      WHERE document_type = $1 AND source_filename = $2`,
    [document.documentType, document.sourceFilename],
  );
  return rows[0] ?? null;
}

async function storeDocument(
  document: SourceDocument,
  pageCount: number,
  chunks: { content: string; metadata: Record<string, unknown> }[],
  vectorJsons: string[],
  relatedWordingFilename: string | null,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM public.policy_documents WHERE document_type = $1 AND source_filename = $2 FOR UPDATE`,
      [document.documentType, document.sourceFilename],
    );

    let relatedWordingDocumentId: string | null = null;
    if (relatedWordingFilename) {
      const wording = await client.query<{ id: string }>(
        `SELECT id FROM public.policy_documents WHERE document_type = 'POLICY_WORDING' AND source_filename = $1`,
        [relatedWordingFilename],
      );
      if (wording.rows.length === 1) {
        relatedWordingDocumentId = wording.rows[0].id;
      }
    }

    const values = [
      document.sourceFilename,
      document.contentHash,
      document.documentType,
      document.insurer,
      document.product,
      document.variant,
      document.uin,
      pageCount,
      relatedWordingDocumentId,
    ];

    let documentId: string;
    if (existing.rows[0]) {
      documentId = existing.rows[0].id;
      await client.query('DELETE FROM public.policy_chunks WHERE document_id = $1', [documentId]);
      await client.query(
        `UPDATE public.policy_documents
            SET title = $1, effective_from = NULL, effective_to = NULL,
                content_hash = $2, document_type = $3, insurer = $4, product = $5,
                product_variant = $6, uin = $7, page_count = $8,
                related_wording_document_id = $9, extraction_status = 'EXTRACTED'
          WHERE id = $10`,
        [...values, documentId],
      );
    } else {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO public.policy_documents
          (plan_code, jurisdiction, version, title, effective_from, effective_to, content_hash,
           document_type, insurer, product, product_variant, uin, source_filename, page_count,
           related_wording_document_id, extraction_status)
         VALUES (NULL, NULL, NULL, $1, NULL, NULL, $2, $3, $4, $5, $6, $7, $1, $8, $9, 'EXTRACTED')
         RETURNING id`,
        values,
      );
      documentId = inserted.rows[0].id;
    }

    for (let offset = 0; offset < chunks.length; offset += CHUNK_INSERT_BATCH_SIZE) {
      const slice = chunks.slice(offset, offset + CHUNK_INSERT_BATCH_SIZE);
      const params: unknown[] = [];
      const placeholders = slice.map((chunk, idx) => {
        const base = idx * 5;
        params.push(
          documentId,
          offset + idx,
          chunk.content,
          JSON.stringify(chunk.metadata),
          vectorJsons[offset + idx],
        );
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
      });
      await client.query(
        `INSERT INTO public.policy_chunks (document_id, chunk_index, content, metadata, embedding)
         VALUES ${placeholders.join(', ')}`,
        params,
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
