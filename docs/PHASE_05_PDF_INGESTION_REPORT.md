# Phase 05 PDF ingestion report

## Implementation summary

Implemented the real-document ingestion path for the seven registered Indian insurance
PDFs. The original PDFs were not modified, no database connection was attempted, and no
migration or ingestion command was run.

The pipeline now:

1. Discovers only the seven registered PDFs.
2. Computes a SHA-256 hash of each original PDF.
3. Extracts text page-by-page with `unpdf`.
4. Restores numbered headings where possible and chunks each page independently.
5. Preserves `page`, `pageEnd`, and normalized `section` in chunk JSON metadata.
6. Generates local EmbeddingGemma document embeddings and validates 768 dimensions.
7. Stores product-document metadata, chunks, vectors, extraction status, and source identity.
8. Processes wording documents before CIS documents so verified CIS relationships can resolve.
9. Uses `(document_type, source_filename)` as the stable source identity and SHA-256 for
   unchanged-file skipping.
10. Replaces changed chunks in a transaction while preserving the existing document ID,
    so CIS foreign keys remain valid during retries.

## Active source and metadata decisions

| Filename | Type | Verified metadata / relationship |
|---|---|---|
| `Aditya Birla.pdf` | `POLICY_WORDING` | Aditya Birla Health Insurance Co. Limited; Activ One; UIN `ADIHLIP27048V022627` |
| `Adityabirla CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | Activ One VYTL; same insurer/UIN; wording relationship intentionally **not** created because VYTL equivalence is unverified |
| `HDFC.pdf` | `POLICY_WORDING` | HDFC ERGO General Insurance Company Limited; HDFC ERGO Group Health Insurance; UIN `HDFHLGP24095V032425` |
| `hdfc CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | Exact insurer/product/UIN match; related to `HDFC.pdf` |
| `ICICI.pdf` | `POLICY_WORDING` | Insurer, product, variant, and UIN remain `NULL` because they were not verified; no CIS is created |
| `SBI.pdf` | `POLICY_WORDING` | SBI General Insurance Company Limited; SBI General Health Alpha; UIN `SBIHLIP26038V012526` |
| `SBI CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | Exact insurer/product/UIN match; related to `SBI.pdf` |

No document is classified as `POLICY_SCHEDULE`. No customer-specific dates, members, sum
insured, or selected benefits are invented.

## Files changed

- `src/ingestion/ingest.ts`: real PDF extraction, embedding, transactional upsert, and retry handling.
- `src/ingestion/chunk.ts`: page-aware PDF chunking and provenance metadata.
- `src/ingestion/policy-file.ts`: source metadata and verified relationship declarations.
- `src/ingestion/relationships.ts`: strict CIS-to-wording compatibility validation.
- `src/ingestion/ingest-utils.ts`: source identity, idempotency, and embedding-dimension checks.
- `sql/002_real_document_ingestion.sql`: additive document-type and relationship constraints/index.
- `test/ingestion.test.ts`: discovery, provenance, document types, relationships, retry safety, and dimensions.
- `package.json`: `test:ingestion` script.

Existing hybrid retrieval already reads document type, source filename, insurer/product/UIN,
and page metadata from the joined search result, so citations continue to expose source
filename, document type, section, and page.

## Extraction smoke-test results

Read-only local extraction and chunking completed for all seven PDFs:

| Filename | Pages | Page texts | Chunks | Chunks without page metadata |
|---|---:|---:|---:|---:|
| `Aditya Birla.pdf` | 56 | 56 | 344 | 0 |
| `Adityabirla CIS.pdf` | 7 | 7 | 24 | 0 |
| `HDFC.pdf` | 87 | 87 | 349 | 0 |
| `ICICI.pdf` | 63 | 63 | 248 | 0 |
| `SBI CIS.pdf` | 9 | 9 | 66 | 0 |
| `SBI.pdf` | 37 | 37 | 327 | 0 |
| `hdfc CIS.pdf` | 16 | 16 | 127 | 0 |

`unpdf` emitted `TT: undefined function: 21` warnings while extracting ICICI, but produced
all 63 page texts and page-aware chunks. The PDF should receive a human extraction review
before production answers rely on affected tables or glyphs.

## Migration

Required migration: `sql/002_real_document_ingestion.sql`.

It adds idempotent checks for the three document types, prevents a CIS from relating to
itself, and adds an index for wording relationships. The existing source-identity unique
index in `sql/001_policy_tables.sql` remains the duplicate-ingestion guard.

## Validation results

Passed:

- `npm run typecheck`
- `npm run test:ingestion` — 5 tests passed
- `npm run test:retrieval` — 2 tests passed
- `git diff --check`
- Seven-PDF extraction/chunk smoke test; all chunks carried page metadata

No PostgreSQL validation was possible or attempted, consistent with the phase constraints.

## Remaining manual steps

1. Review and apply `sql/002_real_document_ingestion.sql` to the PostgreSQL 17 database.
2. Confirm the live schema contains the metadata columns from the existing schema work and
   that the vector dimension is 768.
3. Run the ingestion command in an environment with database access and the local model
   cache available; the command is currently the only step that writes documents/chunks.
4. Review the ICICI extraction warnings and the Aditya Birla VYTL relationship before
   enabling production retrieval across those documents.
5. Run live retrieval/citation checks after ingestion; no live document rows are asserted by
   this report.



