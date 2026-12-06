# Phase 05F migration safety review

## Corrections applied

Updated `sql/003_real_document_schema_compatibility.sql` to:

- Remove all transaction-scoped advisory locks and UUID lock ordering from the relationship
  trigger.
- Retain trigger validation and clear errors for non-CIS relationship sources, missing or
  non-wording targets, and referenced wording type changes.
- Keep both the existing simple foreign key and the composite foreign key.
- Add a catalog preflight for `related_wording_document_type` after `ADD COLUMN IF NOT EXISTS`:
  - requires the column to exist in `public.policy_documents`;
  - requires `attgenerated = 's'` (stored generated);
  - requires `character varying(32)`;
  - requires a generation expression containing the expected relationship ID, `CASE`,
    `IS NULL`, and `POLICY_WORDING` semantics;
  - raises a clear exception instead of silently accepting an ordinary same-named column.
- Preserve duplicate source-identity, invalid document-type, and invalid relationship
  preflight checks.
- Keep the migration additive, rerunnable, and suitable for
  `psql --set ON_ERROR_STOP=1 --single-transaction`.

## Concurrency assessment

The composite foreign key is now the authoritative integrity mechanism. It prevents a CIS
from referencing a non-`POLICY_WORDING` document and prevents a referenced wording row from
changing its document type while the relationship exists. This enforcement is handled by
PostgreSQL FK locking and visibility rules rather than application advisory locks.

The trigger remains useful for clearer validation errors, but it no longer attempts to
serialize rows independently. This removes the prior advisory-lock deadlock risk. A live
two-session PostgreSQL concurrency test was not run because database access is prohibited for
this phase; the static migration test verifies the composite FK and confirms no advisory-lock
calls remain.

## Historical fixtures

Platinum and Silver records remain unchanged, including chunks and embeddings. The separate
retirement operation remains metadata-only: retain the existing structural
`POLICY_WORDING` type, mark `insurer = 'FICTIONAL_LESSON_FIXTURE'`, mark
`extraction_status = 'RETIRED_LESSON_FIXTURE'`, preserve the Markdown source filename, and
exclude that status from active retrieval. No fourth document type is introduced.

## Validation

Passed without PostgreSQL access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:migration-safety` — 2 passed
- `npm run test:retrieval` — 2 passed

No PostgreSQL connection, migration execution, database update, ingestion, or PDF
modification was performed.

## Remaining risks

- The generation-expression preflight uses catalog metadata and must still be verified in a
  staging PostgreSQL 17 instance before production application.
- Insurer/product/UIN compatibility remains application-level validation.
- The historical fixture retirement update and active-retrieval filter remain separate
  operational work and were not executed here.
