# Insurance Assistant Project Audit

Audit date: 2026-11-18

Scope: read-only inspection of the repository and local policy PDFs. No source code, PDFs, database, Docker state, Git state, or environment variables were changed. No external LLM calls were made.

## Executive summary

The project is a TypeScript/Node.js ESM learning implementation of a policy-grounded assistant. Its production path is:

```text
React/Vite -> POST /api/ask/stream -> node:http -> LangGraph
  classify -> expand -> retrieve -> research -> auditDraft
                                   ^       |
                                   |       +-- pass -> synthesize
                                   +-- revise (up to 2) / reject -> humanReview -> synthesize
```

The graph is already safety-oriented: policy-in-force selection happens before search, evidence is restricted to selected document IDs, researcher quotes are checked in code, and final rendering is deterministic. The largest latency risk is the audit/research loop combined with LangGraph node retry policy. A single failed or timed-out audit attempt can be retried up to three total attempts; a `revise` verdict can invoke research and audit again up to two times. The configured 30-second provider timeout therefore aligns with the observed audit timeout, while the retry policy and revise loop multiply the cost.

The four new insurer PDFs are present but are not part of the active ingestion pipeline. `src/ingestion/policy-file.ts` lists only `.md` files directly under `policies/`; `src/ingestion/ingest.ts` never calls the PDF extractor. The existing active dataset is the six fictional Harbourline markdown policies, with one additional duplicate-style PDF fixture under `policies/pdf/` that is explicitly ignored by ingestion.

## 1. Architecture and technology stack

### Repository structure

- `frontend/`: React 19/Vite client, policy selectors, chat history, SSE progress UI, answer/citation rendering.
- `src/api/`: small `node:http` server and REST/SSE handlers.
- `src/graph/`: LangGraph state, nodes, conditional edges, and integration runner.
- `src/retrieval/`: policy-in-force resolution and hybrid vector/keyword search.
- `src/ingestion/`: markdown policy parsing, PDF text extraction, heading restoration, chunking, and ingestion.
- `src/llm/`: local ONNX embedding model and Gemini chat wrappers.
- `src/db/`: `pg` pool and SQL migration runner.
- `sql/`: one idempotent schema file.
- `policies/`: six fictional markdown policies plus five PDFs, including four newly added insurer PDFs and one learning fixture.
- `test/`: unit tests for understanding, reducers, retrieval helpers, graph edges, and quote/synthesis helpers.
- `docs/` and `lessons/`: implementation notes and frontend/architecture documentation.

### Verified stack

- TypeScript, Node.js >=20.12, ESM, executed with `tsx`.
- LangChain core, LangGraph, LangChain Google GenAI, and LangChain text splitters.
- PostgreSQL with `pgvector`, accessed through raw SQL and `pg`.
- Schema vector width: `vector(768)`.
- Local embedding model: `onnx-community/embeddinggemma-300m-ONNX`, fp32, normalized 768-dimensional vectors.
- Gemini chat models are configured by `CHAT_MODEL` and `AUDIT_CHAT_MODEL`; defaults are `gemini-3.5-flash-lite` and `gemini-3.5-flash` in `src/llm/chat.ts`.
- API default port: 8080 (`src/api/server.ts`).
- Docker configuration currently says PostgreSQL/pgvector 16 on host port 5434, not PostgreSQL 17. The README also says Postgres 16/5434. The user-provided “PostgreSQL 17” description is therefore not verified by the code.
- Zod is used for Gemini structured-output schemas, although it is transitive rather than explicitly listed in the root `package.json` dependencies.

Root typecheck passed with `npm run typecheck`.

## 2. Frontend, backend, and request flow

The frontend starts in `frontend/src/App.tsx`. `PolicyBar` supplies `planCode` and `jurisdiction`; `useChat.ts` sends the current question plus up to eight completed same-policy history turns. The normal UI uses `frontend/src/api/stream.ts` and `POST /api/ask/stream`.

The backend has two answer routes and one health route:

- `GET /api/health`
- `POST /api/ask`: invokes `app.invoke()` and returns the mapped final state.
- `POST /api/ask/stream`: invokes `app.stream(..., { streamMode: 'updates' })`, folds updates locally, and emits SSE stage/policy/final/error events.

`src/api/handlers/ask.ts` validates request size and fields, converts the wire request to graph input, and maps graph state to the response contract. It does not add business decisions to the answer. A non-passing audit produces `human-review` status.

The stream endpoint improves perceived latency by exposing stages, but it does not cancel the server-side graph when the browser cancels; the handler notes that the UI stops waiting while the run can continue server-side.

## 3. Four new PDFs

The PDFs were inspected using the repository's `unpdf` extractor (`src/ingestion/pdf-text.ts`). All four yielded text; page counts and extracted character counts are below. The documents are generic policy wordings, not member-specific policy schedules. Consequently, policy-period start/end dates are not populated as a single document-level effective interval. Where the wording includes a policy-period field, it describes values that belong in the Policy Schedule.

| File | Insurer / policy name | UIN | Pages | Version / effective dates found |
|---|---|---|---:|---|
| `policies/Aditya Birla.pdf` | Aditya Birla Health Insurance Co. Limited; Activ One | `ADIHLIP27048V022627` | 56 | UIN encodes product/version information, but no explicit standalone document version or generic effective-from/effective-to date was found. Policy Period is schedule-specific. |
| `policies/HDFC.pdf` | HDFC ERGO General Insurance Company Limited; HDFC ERGO Group Health Insurance | `HDFHLGP24095V032425` | 87 | UIN is the available product/version identifier; no standalone generic effective dates were found. Policy Period is schedule/certificate-specific. |
| `policies/ICICI.pdf` | ICICI Lombard General Insurance Company Limited; ICICI Lombard Complete Health Insurance | `ICIHLIP25035V082425` | 63 | UIN is the available product/version identifier; the Policy Schedule contains blank Start Date/End Date fields in the generic wording. |
| `policies/SBI.pdf` | SBI General Insurance Company Limited; SBI General Health Alpha | `SBIHLIP26038V012526` | 37 | UIN is the available product/version identifier; no standalone generic effective-from/effective-to interval was found. Policy Period is schedule-specific. |

Important ingestion consequence: the current parser expects a front-matter block with `plan_code`, `jurisdiction`, `version`, `title`, `effective_from`, and `effective_to`. None of these PDFs has that project-specific header. They need a reviewed metadata mapping and a PDF-to-policy normalization decision before ingestion can be safe. The existing PDF extractor also relies on numbered heading restoration, which is not equivalent to preserving tables, page numbers, or all layout semantics in these long real-world wordings.

## 4. Existing and old policy documents

### Files currently in the repository's active source set

`src/ingestion/policy-file.ts:listPolicyFiles()` reads only these root-level markdown files:

| File | Database identity from front matter | Effective interval | Role |
|---|---|---|---|
| `silver-fr-2026.md` | `SILVER / FR / 2026.1` | 2026-01-01 to open | fictional policy |
| `platinum-fr-2026.md` | `PLATINUM / FR / 2026.1` | 2026-01-01 to open | fictional policy with prompt-injection test text |

The four obsolete sources were removed from the repository. Their database references are
the exact identities recorded in `docs/PHASE_02_FICTIONAL_CLEANUP_PREVIEW.md`; the live
database was unreachable during cleanup, so no generated UUIDs are asserted here.

The lessons retain historical six-policy examples for teaching, but those examples are not
the current active source set.

`policies/pdf/gold-fr-2026.pdf` is an older learning fixture: it is described as the markdown Gold FR 2026 policy printed to PDF without the front-matter header. `src/ingestion/try-pdf.ts` uses it only for a dry-run extraction/chunking comparison; the ingestion file lister ignores the `pdf/` subdirectory.

No real PDF documents were deleted or moved. Database references remain pending because
the configured PostgreSQL server was not reachable.

## 5. PDF extraction, chunking, and embedding

Markdown ingestion flow:

1. `listPolicyFiles()` enumerates root `.md` files.
2. `readPolicyFile()` parses YAML-like front matter, computes SHA-256 of the whole file, and returns body plus metadata.
3. `chunkPolicy()` splits at Markdown headings and uses `RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 150 })` for long sections. Section paths are prepended to chunk text and stored in JSON metadata.
4. `embedChunks()` prepends `title: none | text: `, tokenizes to max 2048 tokens, runs EmbeddingGemma ONNX, normalizes vectors, and stores 768 dimensions.
5. `store()` replaces the same `(plan_code, jurisdiction, version)` in one transaction and inserts document/chunk rows.

PDF support exists only as utilities: `extractPdfText()` calls `unpdf`; `restoreHeadings()` guesses numbered headings; `try-pdf.ts` is a dry-run. There is no production PDF metadata parser, OCR fallback, page-number metadata, table preservation, or PDF ingestion path.

## 6. PostgreSQL and RAG architecture

`sql/001_policy_tables.sql` creates:

- `policy_documents`: one row per plan/country/version, with title, effective dates, content hash, and a unique `(plan_code, jurisdiction, version)` constraint.
- `policy_chunks`: document foreign key, chunk index, text, JSON metadata, `vector(768)` embedding, generated English `tsvector`, and unique `(document_id, chunk_index)`.

Indexes:

- HNSW cosine index on `policy_chunks.embedding`.
- GIN index on generated `content_tsv`.
- B-tree index on `document_id`.

Policy selection in `src/retrieval/policy-in-force.ts` filters by plan, jurisdiction, and treatment date. It rejects overlapping in-force versions rather than silently choosing one. Search then receives only the selected `document_id`, which is a strong stale-version isolation boundary.

`src/retrieval/search.ts` performs vector and keyword searches in parallel per query, each with 40 candidates, then merges ranks with Reciprocal Rank Fusion (`RRF_K = 60`) and returns three hits per query from the graph retrieval node. Keyword search uses `websearch_to_tsquery('english')`; it requires every query term after stemming. Query embeddings are appended to `search-query-embeddings.txt`, which is a privacy and unbounded-growth concern for production health questions.

`expand.ts` creates up to six deterministic policy-vocabulary queries from detected aspects. Retrieval runs all queries concurrently per selected/comparison policy using `Promise.allSettled`, preserving successful results when one query fails. Evidence is deduplicated by chunk ID through the LangGraph reducer.

## 7. LangGraph workflow and citations

`src/graph/graph.ts` wires the graph. Classification is deterministic (`understanding.ts`), not an LLM call. Expansion is deterministic. Retrieval is SQL plus local embeddings. The only normal external LLM stages are:

- `research`: Gemini structured output with at most 12 claims, chunk IDs, exact quotes, and unanswered items.
- `auditDraft`: Gemini structured output with pass/revise/reject, issues, and confidence.

There is no current synthesizer LLM call: `synthesize.ts` deterministically renders audited claims in the requested format. Its fallback/rendering helpers preserve citation markers and support comparison tables, summaries, bullets, source excerpts, and other formats.

Citation safety is implemented in `quote-check.ts`: claims survive only when the normalized quote occurs in a cited retrieved chunk. The auditor also rechecks quotes and forces a `pass` to `revise` if high-severity issues exist. Final citations are section strings derived from the exact evidence chunks. On failed audit, synthesis returns a human-review message and may include limited quote-validated related wording.

The human-review node is currently a placeholder. It does not call LangGraph `interrupt()` or pause for an actual human; it simply logs and allows synthesis to produce a human-review response.

## 8. Performance investigation

### Code responsible for the observed timings

- Classification at 2–3 ms is consistent with `src/graph/nodes/classify.ts` calling pure `understand()` logic.
- Expansion at 0 ms is consistent with `src/graph/nodes/expand.ts` doing local string construction.
- Retrieval at 54–168 ms is consistent with `src/graph/nodes/retrieve.ts` doing date lookups plus concurrent hybrid searches. Each hybrid search does a local ONNX query embedding and two SQL queries; comparisons multiply searches by policy count.
- Research takes one Gemini structured-output call in `src/graph/nodes/research.ts`.
- Audit takes one Gemini structured-output call in `src/graph/nodes/audit-draft.ts`, with a 30,000 ms `AbortSignal.timeout()` from `src/llm/chat.ts`.
- `src/graph/graph.ts` applies `LLM_RETRY = { maxAttempts: 3, initialInterval: 2000, backoffFactor: 2, maxInterval: 8000 }` to `research`, `auditDraft`, and `synthesize`. The effective maximum for a repeatedly failing node is therefore multiple provider attempts plus backoff; it is not a single 30-second wall-clock cap.
- `src/graph/edges/after-audit.ts` sends `revise` back to `research` while `revisions < 2`. Each revision repeats both research and audit. A first audit timeout followed by retry can explain the observed “30-second timeout + 15–18-second retry” shape; a revise result can add another complete pair.
- `synthesize` is deterministic and should be near zero milliseconds. Its retry policy is unnecessary for the current implementation because it has no external LLM call and normally has no transient operation.

### Accuracy-preserving optimization priorities

1. Add per-node telemetry for attempt number, provider elapsed time, timeout/exception class, prompt size, output parse status, and graph revision number. The existing timing wrapper reports node totals but not retry attempts or provider failure causes.
2. Remove the retry policy from deterministic `synthesize`. Keep retries for provider errors and structured-output parse errors only; do not retry definitive 4xx/auth/quota failures.
3. Replace the broad three-attempt retry on `auditDraft` with a shorter, error-classified policy. A timeout should not immediately be treated as evidence that another identical 30-second attempt will help. Preserve an independent audit, but use a bounded fallback such as deterministic quote/exclusion/coverage checks and route to human review when the independent audit cannot complete.
4. Set a request-level deadline and remaining-budget propagation. Before starting a retry, check remaining time; this prevents a 30-second node timeout plus backoff from exceeding the user-facing SLA.
5. Avoid repeated full research on minor audit issues. Have the auditor return claim indexes and only re-research when a high-severity unsupported/contradictory claim exists. For low-severity issues, drop or deterministically repair the affected claim and audit the reduced set.
6. Keep the current quote validation and policy/date isolation. These are accuracy controls and should not be removed. Candidate optimizations are prompt/evidence minimization, claim-level rework, and deterministic checks before an LLM call.
7. Bound evidence passed to Gemini by selecting the top diverse chunks per aspect, while retaining all required contradiction/exclusion/waiting-period sections. This reduces prompt processing without blindly reducing verification.
8. Batch query embeddings for the expansion set rather than calling `embedQuery()` once per query. This reduces local ONNX overhead and avoids one append-to-log operation per query; retain per-query evidence and rankings.
9. Add a composite/date-aware index for common policy resolution if live row counts grow, and measure HNSW behavior with `EXPLAIN (ANALYZE, BUFFERS)`. Current retrieval timings do not indicate the database is the primary bottleneck.
10. Cancel server-side work on client disconnect using a run-level abort signal if supported by the LangGraph/provider stack. This prevents abandoned 55-second runs from consuming quota and connections.

The observed total is therefore primarily LLM control-flow latency, not classification, expansion, SQL retrieval, or synthesis. The first implementation target should be retry/deadline instrumentation and error classification, followed by bounded audit/revision behavior.

## 9. Existing features

- Policy-in-force date filtering and overlap detection.
- Hybrid semantic and keyword retrieval with HNSW/GIN indexes.
- Deterministic query expansion by insurance aspect.
- Comparison retrieval for named or all available plans in a jurisdiction.
- Exact quote validation before audit and final citation mapping.
- Structured researcher/auditor outputs with Zod validation.
- Exclusion, limit, waiting-period, pre-authorisation, and territory prompts/anchors.
- Prompt-injection-resistant framing: policy text is passed as evidence/data, not instructions.
- Conversational history restricted to the same selected plan/jurisdiction.
- REST and SSE API paths, progress stages, cancellation-aware frontend behavior.
- Deterministic final rendering for multiple response formats.
- Unit tests for understanding, reducers, retrieval helpers, quote checks, synthesis, and graph edges.

## 10. Missing or incomplete features

- The four real insurer PDFs are not mapped, normalized, or ingested.
- No active-dataset retirement mechanism exists. `isStored()` checks hashes but does not deactivate/delete documents absent from the filesystem; old `GOLD/FR/2025.1` remains queryable for historical dates unless explicitly retired.
- No database status/active flag, source filename, page number, insurer, UIN, document checksum registry, or provenance fields exist.
- PDF tables, page-aware citations, OCR fallback, and robust heading/section extraction are missing.
- Generic PDF wordings do not supply member-specific effective dates; there is no Policy Schedule ingestion/model.
- Human review is a placeholder, not an `interrupt()`-backed workflow.
- No LangGraph checkpointing, crash recovery, thread IDs, or resumable runs.
- No request-level timeout/budget, retry-attempt metrics, token/cost accounting, or provider error classification.
- No authentication, authorization, tenant isolation, rate limiting, or production privacy controls are visible.
- Query embedding logging writes raw questions and vectors to a local append-only file.
- API response streaming does not stop the server-side run on browser cancellation.
- Test coverage does not cover real PDFs, PDF metadata extraction, active-dataset reconciliation, live SQL plans, provider timeout behavior, retry behavior, or end-to-end frontend builds in the root test scripts.
- Lesson material still contains historical six-policy examples; the active README and source set no longer present the deleted four as current data.

## 11. Prioritized implementation roadmap

### P0 - Establish safe dataset boundaries

1. Decide the canonical metadata for each real PDF: insurer, product name, UIN, jurisdiction/market, version label, source URL/date, and whether dates come from a generic wording or a member Policy Schedule.
2. Add provenance and lifecycle fields to the schema, preferably with an explicit active/retired state rather than relying on file presence.
3. Create a dry-run PDF normalization/import report with page-aware section metadata and human review of exclusions, waiting periods, limits, claim conditions, and tables.
4. Reconcile the active dataset explicitly so `GOLD/FR/2025.1` is not selected for ordinary current-date queries; preserve it only if historical-answer support is required.

### P1 - Fix latency without weakening verification

1. Instrument provider attempts and graph revisions.
2. Add a request deadline and classify retryable versus terminal provider errors.
3. Remove deterministic-node retries and bound audit retries.
4. Keep one independent audit, but add deterministic pre-audit checks and a safe human-review fallback on audit timeout.
5. Rework only unsupported/high-severity claims instead of rerunning the complete research prompt.

### P1 - Make PDF-grounded citations trustworthy

1. Store source PDF filename, page number/range, section path, insurer, UIN, and extraction confidence per chunk.
2. Preserve tables or convert them to structured text with page references.
3. Add tests for extracted UINs, headings, exclusions, waiting periods, and representative claims from all four PDFs.

### P2 - Production retrieval and operations

1. Batch local query embedding and add query/result caches with policy-version keys.
2. Measure SQL plans and tune HNSW/GIN only from observed workloads.
3. Add request cancellation propagation, quotas, authentication, tenant boundaries, and privacy-safe logs.
4. Add LangGraph checkpointing and a real human-review queue.

### P2 - Product completeness

1. Support member Policy Schedule/effective-date context separately from generic product wordings.
2. Add evaluation sets for coverage, exclusions, waiting periods, claims, comparison, stale-version rejection, contradiction handling, and prompt injection.
3. Update README, frontend labels, and operational documentation to reflect the real insurer dataset and current architecture.
