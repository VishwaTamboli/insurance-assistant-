import { pool } from '../db/pool.ts';
import { embedChunks, initializeEmbeddings } from '../llm/embeddings.ts';
import { chunkPdfPages } from './chunk.ts';
import { extractPdfText } from './pdf-text.ts';
import { listActiveDocuments, type SourceDocument } from './policy-file.ts';
import { verifiedRelationships } from './relationships.ts';
import { assertEmbeddingDimensions, shouldSkipStoredDocument, type StoredDocumentIdentity } from './ingest-utils.ts';

// Product documents deliberately have no invented plan code, jurisdiction, version,
// policy period, member data, or selected limits. Use --force to replace an existing
// source identity after a chunking or metadata change.
const force = process.argv.includes('--force');
const documents = await listActiveDocuments();
const relationships = verifiedRelationships(documents);
const wordingDocuments = documents.filter((document) => document.documentType === 'POLICY_WORDING');
const cisDocuments = documents.filter((document) => document.documentType === 'CUSTOMER_INFORMATION_SHEET');

try {
  await initializeEmbeddings();
  for (const document of [...wordingDocuments, ...cisDocuments]) {
    await ingestDocument(document, relationships, force);
  }
} finally {
  await pool.end();
}

async function ingestDocument(document: SourceDocument, relationships: { cisFilename: string; wordingFilename: string }[], force: boolean) {
  const stored = await findStored(document);
  if (!force && shouldSkipStoredDocument(document, stored)) {
    console.log(`${document.sourceFilename}: unchanged, skipped`);
    return;
  }

  const extracted = await extractPdfText(document.path);
  const chunks = await chunkPdfPages(extracted.pageTexts);
  const vectors = await embedChunks(chunks.map((chunk) => chunk.content));
  assertEmbeddingDimensions(vectors);
  const relationship = relationships.find((item) => item.cisFilename === document.sourceFilename);
  await store(document, extracted.pages, chunks, vectors, relationship?.wordingFilename ?? null);
  console.log(`${document.sourceFilename}: stored ${chunks.length} chunks`);
}

async function findStored(document: SourceDocument): Promise<StoredDocumentIdentity | null> {
  const { rows } = await pool.query<StoredDocumentIdentity>(
    `SELECT id, document_type AS "documentType", source_filename AS "sourceFilename", content_hash AS "contentHash"
     FROM policy_documents
     WHERE document_type = $1 AND source_filename = $2`,
    [document.documentType, document.sourceFilename],
  );
  if (rows.length > 1) throw new Error(`Duplicate stored source identity: ${document.documentType}/${document.sourceFilename}`);
  return rows[0] ?? null;
}

async function store(
  document: SourceDocument,
  pageCount: number,
  chunks: { content: string; metadata: Record<string, unknown> }[],
  vectors: number[][],
  relatedWordingFilename: string | null,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM policy_documents WHERE document_type = $1 AND source_filename = $2 FOR UPDATE`,
      [document.documentType, document.sourceFilename],
    );
    if (existing.rows.length > 1) throw new Error(`Duplicate stored source identity: ${document.documentType}/${document.sourceFilename}`);

    let relatedWordingDocumentId: string | null = null;
    if (relatedWordingFilename) {
      const wording = await client.query<{ id: string }>(
        `SELECT id FROM policy_documents WHERE document_type = 'POLICY_WORDING' AND source_filename = $1`,
        [relatedWordingFilename],
      );
      if (wording.rows.length !== 1) throw new Error(`${document.sourceFilename}: related wording document is not uniquely stored`);
      relatedWordingDocumentId = wording.rows[0].id;
    }

    let documentId: string;
    const values = [document.sourceFilename, document.contentHash, document.documentType, document.insurer,
      document.product, document.variant, document.uin, pageCount, relatedWordingDocumentId];
    if (existing.rows[0]) {
      documentId = existing.rows[0].id;
      // Preserve the document ID so CIS foreign keys remain valid when a wording PDF is
      // reprocessed. Replacing chunks is safe because they cascade from this document.
      await client.query('DELETE FROM policy_chunks WHERE document_id = $1', [documentId]);
      await client.query(
        `UPDATE policy_documents SET title = $1, effective_from = NULL, effective_to = NULL,
           content_hash = $2, document_type = $3, insurer = $4, product = $5,
           product_variant = $6, uin = $7, page_count = $8,
           related_wording_document_id = $9, extraction_status = 'EXTRACTED'
         WHERE id = $10`,
        [...values, documentId],
      );
    } else {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO policy_documents
          (plan_code, jurisdiction, version, title, effective_from, effective_to, content_hash,
           document_type, insurer, product, product_variant, uin, source_filename, page_count,
           related_wording_document_id, extraction_status)
         VALUES (NULL, NULL, NULL, $1, NULL, NULL, $2, $3, $4, $5, $6, $7, $1, $8, $9, 'EXTRACTED')
         RETURNING id`,
        values,
      );
      documentId = inserted.rows[0].id;
    }

    for (const [index, chunk] of chunks.entries()) {
      await client.query(
        `INSERT INTO policy_chunks (document_id, chunk_index, content, metadata, embedding)
         VALUES ($1, $2, $3, $4, $5)`,
        [documentId, index, chunk.content, JSON.stringify(chunk.metadata), JSON.stringify(vectors[index])],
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
