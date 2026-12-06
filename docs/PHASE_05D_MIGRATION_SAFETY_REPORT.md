# Phase 05D migration safety review

## Corrections applied

Updated `sql/003_real_document_schema_compatibility.sql` to:

- Preserve the existing foreign key from `related_wording_document_id` to
  `public.policy_documents(id)`.
- Reject relationships from non-CIS rows.
- Require every referenced document to remain `POLICY_WORDING` using a generated
  discriminator and composite foreign key.
- Reject changing a referenced wording document to another document type while CIS rows
  point to it.
- Retain transaction-scoped advisory locks for clear trigger validation and add the composite
  foreign key as the authoritative concurrent relationship/type guard.
- Scope all catalog checks to `public.policy_documents` or the exact public trigger table.
- Validate invalid document types, invalid relationship values, and duplicate non-null source
  identities before adding constraints/indexes.
- Remain additive and rerunnable without touching policy rows, chunks, embeddings, HNSW, or
  GIN indexes.

## Atomic execution

The migration must be executed as one PostgreSQL transaction with `ON_ERROR_STOP`:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \
  --file=sql/003_real_document_schema_compatibility.sql \
  "$DATABASE_URL"
```

`--single-transaction` rolls back all prior DDL in the file if any statement fails.
`ON_ERROR_STOP=1` is required so `psql` stops on the first SQL error instead of continuing.
Do not run this file through a wrapper that sends statements in separate autocommit
transactions.

## Historical Platinum and Silver records

These rows are fictional lesson fixtures, not real insurer-issued wordings. They must not be
silently presented as real policy documents, and their chunks/embeddings must remain intact.

Use the existing schema rather than inventing a fourth document type:

- Retain `document_type = 'POLICY_WORDING'` only as the legacy structural category needed by
  existing rows and code.
- Set `insurer = 'FICTIONAL_LESSON_FIXTURE'`.
- Set `extraction_status = 'RETIRED_LESSON_FIXTURE'`.
- Set `source_filename` to the existing Markdown filename when known.
- Leave all chunks and embeddings unchanged.
- Exclude `extraction_status = 'RETIRED_LESSON_FIXTURE'` from active production retrieval.

The metadata-only retirement update must be a separately reviewed operation after schema
compatibility is confirmed; it is not included in this migration and was not executed in
Phase 05D. This preserves the supported three-type model while making the fictional status
explicit.

## Validation

Passed without database access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:retrieval` — 2 passed

No PostgreSQL connection, migration execution, ingestion, or PDF modification was performed.
