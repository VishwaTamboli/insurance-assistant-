# Phase 05C migration review

Hardened `sql/003_real_document_schema_compatibility.sql` without connecting to
PostgreSQL or changing data.

Corrections:

- All `policy_documents` references are explicitly scoped to `public`.
- Existing invalid `document_type` values are detected before the check constraint is added.
- Existing invalid CIS relationships are detected before the foreign key and checks are added.
- Duplicate non-null `(document_type, source_filename)` pairs raise a clear exception before
  the unique source-identity index is created; duplicates are never merged or deleted.
- The CIS relationship foreign key remains additive and is paired with a trigger requiring
  the referenced row to be `POLICY_WORDING`.
- Only `CUSTOMER_INFORMATION_SHEET` rows may carry a wording relationship.
- Re-running the migration does not recreate constraints or triggers already scoped to the
  public table.
- No HNSW, GIN, policy-document, or policy-chunk data is dropped or rebuilt.
- The migration remains ordinary transactional PostgreSQL DDL; no concurrent index command
  is used.

Validation completed without database access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:retrieval` — 2 passed

The migration has not been applied and no PDF ingestion was run.
