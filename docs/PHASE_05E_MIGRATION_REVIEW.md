# Phase 05E migration review

## Concurrency review

The previous advisory-lock-only design had a PostgreSQL `READ COMMITTED` visibility risk:
after a trigger waited for a concurrent transaction, a query inside the original statement
could still use that statement's earlier snapshot. Advisory locking serialized the trigger
paths but was not sufficient as the sole integrity mechanism.

The migration now adds a generated relationship discriminator:

```text
related_wording_document_type = NULL when no relationship exists
related_wording_document_type = 'POLICY_WORDING' when related_wording_document_id is set
```

It adds a unique `(id, document_type)` key and a composite foreign key from
`(related_wording_document_id, related_wording_document_type)` to
`(id, document_type)`. PostgreSQL's FK enforcement is now authoritative:

- A CIS insert/update cannot reference a non-wording document.
- A referenced wording row cannot change its `document_type` while the composite FK is in use.
- Missing referenced IDs remain rejected by the existing simple foreign key.
- The existing simple foreign key is preserved.

The trigger remains for clearer errors and source-row validation. Advisory locks were removed
because they were no longer necessary and could introduce lock-order deadlocks. The
composite FK is the authoritative concurrency-safe relationship/type guard.

No live PostgreSQL concurrency test was possible because this phase prohibits database
connections. A static regression test verifies the generated discriminator, composite FK,
parent-type guard, advisory lock, deterministic lock ordering, duplicate preflight, and
absence of destructive/index-rebuild statements.

## Migration safety

The migration remains additive and rerunnable. It does not modify policy rows, chunks,
embeddings, source PDFs, or existing HNSW/GIN indexes. It retains the existing simple CIS
foreign key and adds only the generated relationship discriminator, unique key, and
composite foreign key needed for type-safe relationships.

Execute it atomically with:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \
  --file=sql/003_real_document_schema_compatibility.sql \
  "$DATABASE_URL"
```

Do not execute it through separate autocommit statements. `ON_ERROR_STOP` ensures the first
error aborts `psql`; `--single-transaction` rolls back all migration DDL if any statement
fails.

## Historical fixtures

Platinum and Silver remain unchanged in this phase, including their chunks and embeddings.
The previously documented retirement operation remains safe because it changes only
document metadata: retain the existing `POLICY_WORDING` structural type, set
`insurer = 'FICTIONAL_LESSON_FIXTURE'`, set
`extraction_status = 'RETIRED_LESSON_FIXTURE'`, and record the Markdown source filename.
Active retrieval must exclude that status. No fourth document type is introduced.

## Validation

Passed without database access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:migration-safety` — 2 passed
- `npm run test:retrieval` — 2 passed

Remaining risks:

- The migration still requires live catalog review before execution, especially if a prior
  partial application created a non-generated column with the discriminator name.
- The composite FK enforces target document type, while insurer/product/UIN compatibility
  remains application-level validation.
- PostgreSQL concurrency behavior should be exercised in a staging database with two
  concurrent sessions before production migration.

No PostgreSQL connection, migration execution, database update, ingestion, or PDF
modification was performed.
