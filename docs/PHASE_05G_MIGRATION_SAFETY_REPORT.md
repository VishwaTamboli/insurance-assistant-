# Phase 05G migration definition integrity review

## Corrections applied

Updated `sql/003_real_document_schema_compatibility.sql` to validate existing same-named
objects before reusing them:

- The generated relationship discriminator is checked through PostgreSQL catalogs for:
  - exact column presence on `public.policy_documents`;
  - stored-generated status (`attgenerated = 's'`);
  - exact `character varying(32)` type;
  - the canonical PostgreSQL 17 generation expression for the relationship ID and
    `POLICY_WORDING` value.
- The simple foreign key is checked for exact source table, target table, source key, target
  key, foreign-key type, and validation state.
- The composite unique key and composite foreign key are checked for exact key columns,
  target columns, table, constraint type, and validation state.
- The document-type and CIS relationship checks are checked for validated check constraints
  and canonical PostgreSQL definitions.
- The three product-document indexes are checked for exact btree/uniqueness/key-column/
  predicate definitions before creation or reuse.
- The relationship trigger is checked for exact table, timing, row level, event mask, update
  column list, enabled state, and public trigger function.
- Incompatible objects with expected names now raise clear exceptions rather than being
  silently accepted.

## Concurrency and migration behavior

The composite foreign key remains the authoritative relationship mechanism. All advisory-lock
logic was removed. The trigger retains only validation and clear error messages, eliminating
the prior advisory-lock deadlock risk.

The migration remains additive and rerunnable, and is intended to run atomically with:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \
  --file=sql/003_real_document_schema_compatibility.sql \
  "$DATABASE_URL"
```

No HNSW or GIN index is dropped, rebuilt, or replaced. No policy rows, chunks, embeddings,
or PDFs are modified.

## Historical fixtures and remaining risks

Platinum and Silver remain unchanged. Their separate retirement operation can mark them with
`insurer = 'FICTIONAL_LESSON_FIXTURE'`,
`extraction_status = 'RETIRED_LESSON_FIXTURE'`, and their existing Markdown source filename
without changing chunks or embeddings. No fourth document type is introduced.

Remaining risks:

- The exact catalog checks still require validation in a staging PostgreSQL 17 instance;
  PostgreSQL was not connected during this phase.
- Insurer/product/UIN compatibility remains application-level validation.
- A pre-existing incompatible generated-column definition or named object intentionally stops
  the migration and requires manual remediation rather than automatic replacement.

## Validation

Passed without database access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:migration-safety` — 2 passed
- `npm run test:retrieval` — 2 passed

No PostgreSQL connection, migration execution, ingestion, database update, or PDF
modification was performed.
