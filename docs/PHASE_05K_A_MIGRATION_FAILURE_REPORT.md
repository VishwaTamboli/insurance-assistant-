# Phase 05K-A Migration 003 Failure Investigation

## Result

The generated column itself is correct. The migration failed because the validator compared
PostgreSQL's normalized catalog expression against an incorrectly normalized expected string.

No migration rerun or database modification was performed.

## Failing validator

At migration lines 48–53, the validator does:

```sql
regexp_replace(discriminator_expression, '\s+', '', 'g') <>
  'CASEWHEN(related_wording_document_idISNULL)THENNULL::character varyingELSE''POLICY_WORDING''::character varyingEND'
```

PostgreSQL reported the actual catalog expression as:

```sql
CASE
    WHEN (related_wording_document_id IS NULL)
    THEN NULL::character varying(32)
    ELSE 'POLICY_WORDING'::character varying(32)
END
```

After whitespace removal, the actual expression is effectively:

```text
CASEWHEN(related_wording_document_idISNULL)THENNULL::charactervarying(32)ELSE'POLICY_WORDING'::charactervarying(32)END
```

The expected string differs in two ways:

1. It omits the `(32)` typmod on both `character varying` casts.
2. It retains a space in `character varying`, even though whitespace was removed only from
   the actual expression.

Therefore the validator rejects a valid stored generated PostgreSQL 17 expression. This is
catalog normalization/expected-string logic, not an incorrect generated column.

## Rollback verification

Read-only PostgreSQL verification after the failure:

- Database: `insurance_policy`
- PostgreSQL: 17.11
- `policy_documents` rows: 0
- `policy_chunks` rows: 0
- Non-null embeddings: 0
- Orphan chunks: 0
- Phase 05 metadata columns present: none
- `related_wording_document_type` present: no
- Phase 05 metadata indexes present: none
- Phase 05 constraints present: none
- Phase 05 triggers present: none

Only the original legacy primary key and `(plan_code, jurisdiction, version)` unique
constraint/index remain. The single-transaction execution rolled back all migration changes.

## Smallest safe correction

Update only the expected-expression comparison so both sides use the same canonical form,
including the `varchar(32)` typmods. The corrected comparison should normalize the actual
catalog expression to:

```text
CASEWHEN(related_wording_document_idISNULL)THENNULL::charactervarying(32)ELSE'POLICY_WORDING'::charactervarying(32)END
```

The correction must not replace the generated column, add data updates, or alter any policy,
chunk, embedding, index, or PDF. After approval, rerun only the migration through:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \
  --file=sql/003_real_document_schema_compatibility.sql \
  "$DATABASE_URL"
```

Then perform read-only post-migration catalog and count validation before ingestion.
