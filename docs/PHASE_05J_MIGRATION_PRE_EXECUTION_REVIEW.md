# Phase 05J Migration 003 Final Pre-Execution Review

## Recommendation

**Conditional GO for migration 003, after a verified backup and operator review.** The live
database is currently empty of policy documents and chunks after Phase 05I, so there are no
existing policy rows, duplicate source identities, CIS relationships, or legacy fixtures
that could conflict with the additive schema changes. Do not run PDF ingestion until the
migration completes and its post-migration catalog checks pass.

The migration itself was not executed.

## Live database state

Read-only verification connected to:

- Database: `insurance_policy`
- User: `vishwa`
- PostgreSQL: 17.11, `server_version_num = 170011`
- Host/port: `localhost:5432`

Current document/chunk state:

| Measure | Result |
|---|---:|
| `policy_documents` rows | 0 |
| `policy_chunks` rows | 0 |
| Non-null embeddings | 0 |
| Orphan chunks | 0 |

The two fictional records and their cascaded chunks were removed in Phase 05I. No real PDF
records exist yet.

## Migration SQL review

### Syntax and PostgreSQL 17 compatibility

The migration uses PostgreSQL 17-compatible features already supported by the target server:

- `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
- Stored generated columns
- `pg_attribute`, `pg_attrdef`, `pg_constraint`, `pg_index`, `pg_trigger`, and related
  catalog inspection
- `pg_get_expr`, `pg_get_constraintdef`, `pg_get_triggerdef`-compatible catalog APIs
- Transactional `DO` blocks, constraints, indexes, functions, and triggers

The migration does not use `CREATE INDEX CONCURRENTLY`, which would be incompatible with
the required single-transaction execution.

### Idempotency and definition checks

The migration is designed to rerun safely:

- Missing metadata columns are added; existing columns are inspected.
- The generated discriminator must be a stored generated `varchar(32)` with the exact
  expected canonical expression. An ordinary same-named column fails clearly.
- Existing simple FK, composite unique key, composite FK, check constraints, indexes, and
  relationship trigger are checked for expected table, columns, definitions, validation,
  event mask, and enabled state. Same-named incompatible objects fail rather than being
  silently reused.
- Duplicate non-null `(document_type, source_filename)` values fail before source-identity
  index creation.
- Invalid document types and invalid existing relationships fail before constraints are added.

### Relationship integrity

The existing simple FK is preserved:

```text
related_wording_document_id -> policy_documents.id
```

The composite FK remains authoritative for target type:

```text
(related_wording_document_id, related_wording_document_type)
  -> (policy_documents.id, policy_documents.document_type)
```

The generated discriminator is `NULL` without a relationship and `POLICY_WORDING` when a
relationship ID is present. The trigger remains for clear validation errors, but has no
advisory locks. HDFC and SBI CIS relationships can be stored after ingestion; Aditya Birla
CIS remains unlinked because `VYTL` compatibility is unresolved.

### Legacy defaults and current data

`document_type` defaults to `POLICY_WORDING` when added. This preserves the existing schema’s
legacy assumption for pre-existing policy rows, but it must not be interpreted as proof that
an arbitrary historical fixture is a real insurer-issued wording. In the current live
database there are zero rows, so no existing row receives that default. Future legacy or
fixture data must be explicitly classified before insertion.

The existing `policy_chunks.embedding` is `vector(768)`, and the HNSW, GIN, document, and
primary-key indexes remain present. Migration 003 does not alter or rebuild them.

## Approved execution command

After backup and final operator approval, run only:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \
  --file=sql/003_real_document_schema_compatibility.sql \
  "$DATABASE_URL"
```

Do not use `npm run db:migrate` for this execution because `src/db/migrate.ts` runs SQL files
through the application pool without an explicit single transaction around the migration
file. Do not start Docker or use `db:reset`.

## Backup and rollback procedure

Before execution:

1. Confirm the database identity and server version with a read-only `SELECT`.
2. Create and verify a custom-format backup of the actual database:

   ```sh
   pg_dump --format=custom \
     --file=/secure/backup/location/insurance_policy-before-phase05j.dump \
     "$DATABASE_URL"
   ```

3. Record the backup path, timestamp, database, server version, and file size.

Rollback behavior:

- If any migration statement fails, `ON_ERROR_STOP` plus `--single-transaction` rolls back
  all migration DDL automatically.
- If post-migration validation fails after an accidental commit, stop ingestion and restore
  the verified dump into an isolated recovery database first. Compare catalogs before any
  production restoration.
- Do not restore fictional policy rows or rerun ingestion as a rollback mechanism.

## ICICI extraction warning

The warning is:

```text
TT: undefined function: 21
```

It is emitted by the PDF text extraction stack while processing an embedded PDF font/type
table. It did not prevent extraction from returning all 63 pages:

- PDF page count: 63
- Extracted page-text objects: 63
- Local page-aware chunks: 248
- Chunks without page metadata: 0

The extracted text contains the page-1 identifiers and policy title:

- ICICI Lombard
- Complete Health Insurance Policy Wording
- UIN `ICIHLIP25035V082425`

It also contains table-like content such as the Policy Schedule, Annual Sum Insured,
Benefits, Claims, and Waiting Periods across the document. The warning therefore does not
indicate a missing page or failed citation page number, but it does leave a residual risk
that a specific glyph or table cell represented by the affected font function is flattened
or misread. ICICI requires human review of table-heavy and symbol-heavy clauses before
production answers rely on them. The original PDF was not modified.

## Final audit status

All seven real PDFs exist locally and none is in PostgreSQL. Their local SHA-256 hashes and
page/chunk counts are recorded in the Phase 05I report. No page-level citation metadata or
CIS relationship has been persisted yet because ingestion has not run.

## Remaining blockers and risks

- A verified database backup is required before migration execution.
- Migration 003 still needs the exact post-run catalog validation in the live PostgreSQL 17
  instance; this review was static plus read-only state inspection.
- ICICI text/table fidelity needs human review after migration and ingestion.
- ICICI metadata declarations in `src/ingestion/policy-file.ts` remain `NULL` even though
  page 1 exposes insurer/product/UIN; implementation changes were prohibited in this phase.
- No real-document ingestion or citation validation has been performed.
