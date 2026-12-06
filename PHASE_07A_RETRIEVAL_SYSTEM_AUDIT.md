# Phase 07A — Retrieval System Audit

Date: 2026-12-03  
Scope: read-only source and test inspection. No PostgreSQL connection, ingestion, migration, code, PDF, or embedding changes were performed.

## Executive result

The low-level retrieval implementation is present and internally consistent for a known `policy_documents.id`: it generates normalized 768-dimensional EmbeddingGemma query vectors, performs pgvector cosine search, performs PostgreSQL full-text search, and merges the two lists with RRF. Search hits carry document metadata and page provenance.

The production graph has a critical compatibility gap. `retrieve()` first calls `findPolicyInForce(planCode, jurisdiction, treatmentDate)`, which only searches legacy policy fields (`plan_code`, `jurisdiction`, `effective_from`, `effective_to`). The seven real PDF documents were intentionally ingested with those legacy fields NULL. Therefore normal production requests cannot resolve a real PDF to a document ID and will return no evidence before vector or keyword retrieval runs.

**Overall status: NOT READY for production retrieval of the seven PDFs.**

## Findings checklist

| Area | Status | Finding |
|---|---|---|
| Query embeddings | PASS | Query prefix, local EmbeddingGemma model, tokenizer truncation, normalization, and dimension assertions are defined consistently. |
| Stored/query dimension | PASS | Code expects 768 dimensions, matching `vector(768)` and the ingested corpus. |
| Vector search | PASS | Uses pgvector cosine distance `<=>`; orders by distance and returns `1 - distance` as similarity. |
| Vector index compatibility | PASS | The schema uses an HNSW cosine index, matching the query operator. |
| PostgreSQL keyword search | PASS with limitation | Uses generated English `tsvector`, `websearch_to_tsquery('english', ...)`, and `ts_rank_cd`. |
| Hybrid search | PASS | Runs vector and keyword searches concurrently and merges up to 40 candidates per method with RRF `k=60`. |
| Production document resolution | FAIL | The graph resolves only legacy plan/jurisdiction/date records; real PDF rows have NULL legacy identity/effective-date fields. |
| Metadata filters | FAIL | Public vector/keyword/hybrid functions accept only `documentId`, query, and limit; no document type, insurer, product, product variant, or UIN filters are supported. |
| CIS relationship retrieval | PARTIAL | Relationships are stored and validated during ingestion, but retrieval does not traverse or use them. |
| Page provenance | PASS at source level | Search hits and API `sources` preserve `page` and `pageEnd`. |
| Final citation attribution | PARTIAL | API sources include filename/type/insurer/product/UIN/page, but final `citations` are only section strings. |
| Deduplication | PASS with limitation | Evidence is deduplicated by chunk ID, but there is no diversity or near-duplicate-content control. |
| Retrieval tests | PARTIAL | Orchestration/reducer tests exist; SQL, pgvector, real-corpus, filters, citation, and retrieval-accuracy tests do not. |

## 1. Query embedding generation

`src/llm/embeddings.ts` configures:

- Model: `onnx-community/embeddinggemma-300m-ONNX`.
- Query prefix: `task: search result | query: `.
- Document prefix: `title: none | text: `.
- Tokenizer: padding and truncation with a maximum of 2,048 tokens.
- Output: `sentence_embedding`, checked for the expected batch size and 768 dimensions.
- Normalization: every vector is L2-normalized before storage or search.

This matches the ingestion implementation’s EmbeddingGemma model, prompt contract, normalization, and database `vector(768)` type. Changing the model or either prefix would require re-embedding the stored corpus.

The query path also appends every query vector to `search-query-embeddings.txt`. This is useful for diagnostics but is a data-retention consideration and is not part of retrieval correctness.

## 2. Vector similarity search

`vectorSearch(documentId, query, limit)`:

1. Embeds the query with the local model.
2. Joins `policy_chunks` to `policy_documents`.
3. Filters strictly on `c.document_id = $1`.
4. Orders by `embedding <=> $2::vector`.
5. Returns `1 - (embedding <=> query)` as the higher-is-better score.
6. Applies the caller’s limit, default 10.

The operator and score are cosine distance/similarity, and the HNSW index uses `vector_cosine_ops`, so the metric is aligned.

There is no similarity threshold. A caller always receives the requested number of nearest chunks when enough chunks exist, even if the best result is weakly related. The later quote and audit stages reduce unsupported answers, but low-quality evidence can still enter the research prompt.

## 3. Keyword and hybrid retrieval

`keywordSearch()` uses the generated `content_tsv` and English stemming through `websearch_to_tsquery`. It returns `ts_rank_cd` scores and requires a full-text match. This is useful for exact policy vocabulary, numbers, and terms that embeddings may miss, but the English configuration can be a poor fit for identifiers, punctuation-heavy UINs, abbreviations, and some insurer/product names.

`hybridSearch()`:

- requests 40 vector candidates and 40 keyword candidates;
- runs both searches concurrently;
- uses chunk ID as the merge key;
- adds `1 / (60 + rank)` for each list in which a chunk appears;
- sorts by RRF score and returns the requested final limit, default 10.

The graph calls hybrid search with `limit = 3` per expanded query. It may run up to six expanded queries, so up to 18 raw hits can be collected before global chunk-ID deduplication. The RRF score is a rank-fusion score, not a calibrated relevance probability.

## 4. Filtering and document selection

The low-level search API does not support filters for:

- `document_type`;
- insurer;
- product;
- `product_variant`;
- UIN;
- source filename; or
- CIS versus policy wording.

It only accepts a document UUID. The graph obtains that UUID from `findPolicyInForce()` using legacy `plan_code`, `jurisdiction`, and effective dates.

This is the central mismatch:

- Real PDF rows use source metadata and have NULL `plan_code`, `jurisdiction`, `version`, and effective dates by design.
- `findPolicyInForce()` requires `plan_code = $1`, `jurisdiction = $2`, and `effective_from <= date`.
- The seven PDFs therefore cannot be selected by the current production graph path.
- If a caller already supplies a real PDF UUID directly to `vectorSearch()` or `hybridSearch()`, the low-level queries can search it, but the public request/graph flow does not provide that resolution path.

## 5. CIS-to-wording relationship handling

The ingestion and database layers preserve the two verified relationships and leave Aditya Birla CIS unlinked. Retrieval does not use `related_wording_document_id` or `related_wording_document_type`:

- searching a wording document does not automatically include its CIS;
- searching a CIS does not automatically include the wording;
- no relationship-aware filter or expansion exists;
- the graph’s policy resolution is based on legacy policy rows, not product-document rows.

This is conservative with respect to the unverified Aditya Birla VYTL relationship, but it also means verified HDFC/SBI CIS context is not automatically available alongside wording results. Phase 07B should define whether CIS is searched independently, included as an explicitly related source, or used only for supplementary evidence.

## 6. Ranking, limits, and duplicate handling

Current limits are:

- low-level vector/keyword default: 10;
- hybrid candidate pool: 40 per method;
- hybrid default output: 10;
- graph hits per expanded query: 3;
- maximum expanded queries: 6.

`mergeEvidence()` removes repeated chunk IDs while retaining the first occurrence. This prevents duplicate chunks from flooding the evidence list, but it does not:

- preserve the best score when the same chunk is returned by different query paths;
- diversify by page, section, document, or insurer;
- collapse near-identical adjacent chunks;
- enforce a per-document or per-source quota; or
- apply a relevance threshold.

For a single document, this is generally safe. For future multi-document/product retrieval, lack of source and page diversity controls could overrepresent one document or one repeated section.

## 7. Page-level citations and source attribution

The SQL projections include:

- section from chunk metadata;
- `page` and `pageEnd` from chunk metadata;
- document type;
- source filename;
- insurer;
- product;
- product variant; and
- UIN.

`AnswerResponse.sources` exposes those fields, so the API has enough data to render a source filename, document type, and page citation.

However, `Final.citations` and the deterministic answer renderers currently cite only section strings. The answer’s `[n]` markers map to section-only citations, while page/source data is available separately in `sources`. A client that renders only `citations` will not receive a complete page-level citation. This is a traceability gap, especially for similarly named sections across seven PDFs.

The quote checker validates that quoted text exists in the retrieved chunk, which is a strong support check, but it does not independently verify the page citation or source identity at answer-render time.

## 8. Existing tests and evaluation coverage

Confirmed tests:

- `test/retrieve.test.ts`: concurrent expanded-query orchestration, preservation of per-query results, failed-query isolation, and chunk-ID evidence deduplication.
- `test/ingestion.test.ts`: active seven-PDF discovery, page provenance in chunking, relationship registry decisions, retry identity helper, and 768-dimension assertion helper.
- `src/eval/recall.ts` / `src/eval/retrieval-questions.ts`: a recall-at-3 evaluation comparing vector, keyword, and hybrid search.

Coverage gaps:

- no live SQL retrieval tests against the seven-document corpus;
- no test of pgvector cosine ordering or RRF ordering;
- no test of metadata filters because none are implemented;
- no test of real PDF document resolution through the API graph;
- no test that HDFC/SBI CIS relationships affect retrieval;
- no page/filename citation contract test;
- no evaluation labels for the seven Indian PDFs;
- existing recall questions target retired fictional GOLD/SILVER/PLATINUM policy identities and are not valid production-corpus evaluation cases;
- `npm run eval:recall` requires a database and embeddings but its labelled dataset does not represent the current corpus.

No test or evaluation result is claimed by this audit; the findings above are based on source inspection.

## What currently works

1. Embedding model, prompts, normalization, and 768 dimensions are aligned between ingestion and retrieval.
2. pgvector cosine search and its HNSW operator class are aligned.
3. PostgreSQL full-text search and hybrid RRF merging are implemented.
4. Retrieval is parameterized and restricted to a selected document UUID at the SQL layer.
5. Search hits retain document metadata and page provenance.
6. Quote validation, audit routing, and evidence deduplication provide useful downstream safety checks.
7. Verified CIS relationships are enforced in storage, even though retrieval does not yet consume them.

## What is missing or risky

1. Real-PDF document resolution from insurer/product/UIN/source metadata is missing; the current graph cannot reach the production PDF rows.
2. There are no retrieval filters for document type, insurer, product, variant, UIN, or source filename.
3. Relationship-aware retrieval for verified CIS/wording pairs is missing.
4. Final answer citations do not directly include filename, document type, or page number.
5. No relevance threshold, source diversity policy, or calibrated confidence exists at retrieval level.
6. English full-text tokenization may underperform for UINs, abbreviations, symbols, and exact numeric policy values.
7. Current recall labels are fictional and stale relative to the production corpus.
8. The ICICI extraction warning was visually cleared for meaning, but its page-56 source layout ambiguity should be represented in targeted evaluation cases.

## Recommended Phase 07B plan

1. Add a product-document resolver that selects real PDF records by explicit source metadata and/or a reviewed account-to-product mapping, without inventing `plan_code`, jurisdiction, version, or policy dates.
2. Add parameterized retrieval filters for document type, insurer, product, variant, UIN, and source filename, with safe allowlists for production sources.
3. Define relationship-aware retrieval semantics: include only verified CIS relationships, never infer Aditya Birla VYTL compatibility, and preserve source type in every hit.
4. Upgrade the citation contract so answer citations include source filename, document type, and PDF page/page range, while retaining section names.
5. Add live retrieval tests against the seven-document corpus covering vector ordering, keyword exactness, RRF, filters, relationships, page metadata, and no-result behavior.
6. Replace fictional recall labels with reviewed Indian-PDF question sets covering benefits, exclusions, waiting periods, limits, claims, CIS summaries, and ICICI table/page-56 cases.
7. Add retrieval safeguards: configurable similarity/keyword thresholds, per-source/page diversity, and observability for zero-hit or weak-hit queries.
8. Run the revised evaluation only after the resolver and citation contract are implemented; record actual recall and precision results rather than relying on the old fictional benchmark.
