import { pool } from '../db/pool.ts';
import { embedQuery, shouldUseLocalEmbeddings } from '../llm/embeddings.ts';

export interface SearchHit {
  id: string;
  section: string; // "3. Treatment abroad > 3.1 Emergency treatment in the territorial area"
  content: string;
  score: number;   // higher = better, but each search uses its own scale (see below)
  chunkIndex?: number;
  documentType?: string;
  sourceFilename?: string;
  page?: number;
  pageEnd?: number;
  insurer?: string;
  product?: string;
  productVariant?: string;
  uin?: string;
}

// How many results each search hands over to the merge (the guide uses 40).
const CANDIDATES = 40;
// The constant in Reciprocal Rank Fusion. 60 is the usual choice.
const RRF_K = 60;

// Search by meaning. score = cosine similarity, as in piece 3 (1 = same meaning).
// <=> is pgvector's cosine distance, which is 1 minus the similarity.
export async function vectorSearch(documentId: string, query: string, limit = 10): Promise<SearchHit[]> {
  const vector = await embedQuery(query);
  const { rows } = await pool.query<SearchHit>(
    `SELECT c.id, c.metadata->>'section' AS section, c.content,
            d.document_type AS "documentType", d.source_filename AS "sourceFilename",
            (c.metadata->>'page')::int AS page, (c.metadata->>'pageEnd')::int AS "pageEnd",
            d.insurer, d.product, d.product_variant AS "productVariant", d.uin,
            c.chunk_index AS "chunkIndex",
            1 - (embedding <=> $2::vector) AS score
     FROM policy_chunks c JOIN policy_documents d ON d.id = c.document_id
     WHERE c.document_id = $1
     ORDER BY embedding <=> $2::vector
     LIMIT $3`,
    [documentId, JSON.stringify(vector), limit],
  );
  return rows;
}

// Search by words, after both sides are cut to their stems. Strict websearch matching
// runs first; if it returns fewer than `limit` hits, a relaxed OR-ranked full-text query
// fills the remainder so natural-language queries still surface the best clauses.
export async function keywordSearch(documentId: string, query: string, limit = 10): Promise<SearchHit[]> {
  const { rows: strictRows } = await pool.query<SearchHit>(
    `SELECT c.id, c.metadata->>'section' AS section, c.content,
            d.document_type AS "documentType", d.source_filename AS "sourceFilename",
            (c.metadata->>'page')::int AS page, (c.metadata->>'pageEnd')::int AS "pageEnd",
            d.insurer, d.product, d.product_variant AS "productVariant", d.uin,
            c.chunk_index AS "chunkIndex",
            ts_rank_cd(content_tsv, terms) AS score
     FROM policy_chunks c JOIN policy_documents d ON d.id = c.document_id,
          websearch_to_tsquery('english', $2) AS terms
     WHERE c.document_id = $1 AND c.content_tsv @@ terms
     ORDER BY score DESC
     LIMIT $3`,
    [documentId, query, limit],
  );
  if (strictRows.length >= limit) return strictRows;

  const words = [...new Set(
    query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((word) => word.length >= 2),
  )];
  if (words.length === 0) return strictRows;

  const { rows: relaxedRows } = await pool.query<SearchHit>(
    `WITH relaxed AS (
       SELECT string_agg(t::text, ' | ')::tsquery AS terms
         FROM unnest($2::text[]) AS w,
              plainto_tsquery('english', w) AS t
        WHERE numnode(t) > 0
     )
     SELECT c.id, c.metadata->>'section' AS section, c.content,
            d.document_type AS "documentType", d.source_filename AS "sourceFilename",
            (c.metadata->>'page')::int AS page, (c.metadata->>'pageEnd')::int AS "pageEnd",
            d.insurer, d.product, d.product_variant AS "productVariant", d.uin,
            c.chunk_index AS "chunkIndex",
            ts_rank_cd(content_tsv, relaxed.terms) AS score
     FROM policy_chunks c
     JOIN policy_documents d ON d.id = c.document_id,
          relaxed
     WHERE c.document_id = $1
       AND relaxed.terms IS NOT NULL
       AND c.content_tsv @@ relaxed.terms
     ORDER BY score DESC
     LIMIT $3`,
    [documentId, words, limit],
  );

  const seen = new Set(strictRows.map((hit) => hit.id));
  const combined = [...strictRows];
  for (const hit of relaxedRows) {
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    combined.push(hit);
    if (combined.length >= limit) break;
  }
  return combined;
}

// Both searches, merged with Reciprocal Rank Fusion (RRF): in each list, a chunk earns
// 1 / (60 + its rank), and a chunk found by both searches adds the two together.
// score = that sum. It uses ranks, not scores, because the two scales can't be compared.
// In low-memory deployments (e.g., Render Free Tier), falls back directly to keyword search.
export async function hybridSearch(documentId: string, query: string, limit = 10): Promise<SearchHit[]> {
  if (!shouldUseLocalEmbeddings()) {
    return keywordSearch(documentId, query, limit);
  }

  const [vectorHits, keywordHits] = await Promise.all([
    vectorSearch(documentId, query, CANDIDATES).catch((error: unknown) => {
      console.warn(
        '[search] vector search unavailable, falling back to keyword search:',
        error instanceof Error ? error.message : String(error),
      );
      return [] as SearchHit[];
    }),
    keywordSearch(documentId, query, CANDIDATES),
  ]);

  const merged = new Map<string, SearchHit>();
  for (const hits of [vectorHits, keywordHits]) {
    hits.forEach((hit, index) => {
      const rank = index + 1;
      const entry = merged.get(hit.id) ?? { ...hit, score: 0 };
      entry.score += 1 / (RRF_K + rank);
      merged.set(hit.id, entry);
    });
  }

  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Add bounded same-document context around selected chunks. The original hits remain
 * ranked evidence; neighboring chunks supply continuations, exceptions, definitions,
 * and table context that often cannot be answered from one isolated page chunk. */
export async function expandSearchContext(
  documentId: string,
  hits: SearchHit[],
  radius = 1,
  query = pool.query.bind(pool),
): Promise<SearchHit[]> {
  const indexes = [...new Set(hits.map((hit) => hit.chunkIndex).filter((index): index is number => index !== undefined))];
  if (indexes.length === 0) return hits;
  const min = Math.min(...indexes) - radius;
  const max = Math.max(...indexes) + radius;
  const result = await query<SearchHit>(
    `SELECT c.id, c.metadata->>'section' AS section, c.content,
            d.document_type AS "documentType", d.source_filename AS "sourceFilename",
            (c.metadata->>'page')::int AS page, (c.metadata->>'pageEnd')::int AS "pageEnd",
            d.insurer, d.product, d.product_variant AS "productVariant", d.uin,
            c.chunk_index AS "chunkIndex", 0::float8 AS score
       FROM policy_chunks c JOIN policy_documents d ON d.id = c.document_id
      WHERE c.document_id = $1 AND c.chunk_index BETWEEN $2 AND $3
      ORDER BY c.chunk_index`,
    [documentId, min, max],
  );
  const byId = new Map(hits.map((hit) => [hit.id, hit]));
  for (const hit of result.rows) {
    const original = byId.get(hit.id);
    byId.set(hit.id, original && original.score > hit.score ? original : hit);
  }
  return [...byId.values()];
}

/** Search several approved documents, preserving each hit's document provenance. */
export async function hybridSearchAcrossDocuments(
  documentIds: string[],
  query: string,
  limit = 10,
  search: (documentId: string, query: string, limit?: number) => Promise<SearchHit[]> = hybridSearch,
): Promise<SearchHit[]> {
  const resultSets = await Promise.all(documentIds.map((id) => search(id, query, CANDIDATES)));
  const merged = new Map<string, SearchHit>();
  for (const hits of resultSets) {
    hits.forEach((hit, index) => {
      const entry = merged.get(hit.id) ?? { ...hit, score: 0 };
      entry.score += 1 / (RRF_K + index + 1);
      merged.set(hit.id, entry);
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}
