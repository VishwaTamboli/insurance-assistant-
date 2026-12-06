# Phase 05B schema compatibility audit

## Scope and safety

This was a static audit only. PostgreSQL was not contacted, migrations were not executed,
PDF ingestion was not run, and original PDFs and historical Silver/Platinum fixtures were
not modified.

## Actual schema supplied for the live database

The live database currently exposes the legacy columns:

- `policy_documents`: `id`, `plan_code`, `jurisdiction`, `version`, `title`,
  `effective_from`, `effective_to`, `content_hash`
- `policy_chunks`: `id`, `document_id`, `chunk_index`, `content`, `metadata`,
  `embedding vector(768)`, `content_tsv`
- `policy_chunks.document_id` references `policy_documents.id` with `ON DELETE CASCADE`

The supplied live schema does not list the product-document columns required by Phase 05.
Their presence is therefore not assumed.

## Compatibility findings

### Compatible existing fields

The ingestion implementation correctly uses the existing fields:

- `policy_documents.id` for document identity and CIS references
- `policy_documents.title` for the source filename display title
- `policy_documents.content_hash` for content idempotency
- `policy_chunks.document_id`, `chunk_index`, `content`, `metadata`, and `embedding`
- `policy_chunks.embedding` with exactly 768 dimensions

The existing `ON DELETE CASCADE` behavior is compatible with replacing chunks for an
existing document. The implementation now preserves the document ID during retries, so a
CIS relationship is not broken when its wording document is reprocessed.

### Missing columns required by ingestion

The live schema description does not include:

- `document_type`
- `insurer`
- `product`
- `product_variant`
- `uin`
- `source_filename`
- `page_count`
- `related_wording_document_id`
- `extraction_status`

The ingestion SQL references every one of these columns. It also inserts `NULL` into
`plan_code`, `jurisdiction`, `version`, and `effective_from` for product-level PDFs, so
those legacy columns must be nullable. A live schema retaining their original `NOT NULL`
constraints would reject every real PDF insert.

### Source identity

The required idempotency identity is:

```text
(document_type, source_filename)
```

The existing legacy uniqueness on `(plan_code, jurisdiction, version)` does not provide
source identity for product PDFs because all product-level schedule fields are intentionally
`NULL`. `sql/001_policy_tables.sql` creates the required partial unique index, but the
live schema description does not confirm that it has been applied. The corrected
compatibility migration creates it explicitly and does not remove existing historical
schedule rows.

`sql/002_real_document_ingestion.sql` previously created a second, redundant unique index
with a different name. That duplicate creation was removed; the single source-identity
index is now owned by the compatibility migration / existing `001` migration.

### CIS relationship

The required foreign key is:

```text
policy_documents.related_wording_document_id
  -> policy_documents.id
```

The original migrations add this relationship, but it is absent from the supplied live
schema description. The corrected migration adds it only if it is missing.

The database constraint prevents a document from relating to itself and enforces document
ID referential integrity. The hardened migration also adds a scoped trigger that requires
the referenced row to have `document_type = 'POLICY_WORDING'` and rejects relationships
from non-CIS rows. Exact insurer/product/UIN compatibility is still validated in
`src/ingestion/relationships.ts`, because the existing single-column relationship does
not carry enough information for a database FK to compare all product metadata. Aditya
Birla CIS remains unlinked because `VYTL` equivalence is unresolved.

### Indexes

The ingestion and retrieval paths require:

- Unique `(document_type, source_filename)` partial index for retry/idempotency
- Product-scope index on `(insurer, product, product_variant, uin, document_type)`
- Relationship index on `related_wording_document_id`
- Existing chunk HNSW vector index
- Existing chunk GIN full-text index
- Existing chunk document ID index

The supplied live schema only explicitly confirms the vector type and cascade, not these
indexes. The additive migration creates only the missing product-document indexes and
leaves existing chunk indexes intact.

## Migration ordering and correction

`sql/001_policy_tables.sql` contains both initial table creation and compatibility alters.
When replayed through the repository migration runner, it can add the Phase 05 columns,
but it is not safe to assume it has already run against the supplied live schema.

`sql/002_real_document_ingestion.sql` assumes all Phase 05 columns already exist and is
therefore not standalone against the supplied live schema. It also previously duplicated
the source-identity index.

Added:

- `sql/003_real_document_schema_compatibility.sql`

This migration is additive and idempotent. It:

1. Makes legacy schedule-only fields nullable for product documents.
2. Adds all nine product-document metadata fields with safe defaults where applicable.
3. Preflights invalid document types, invalid relationship values, and duplicate non-null
   source identities, raising clear exceptions without deleting or merging data.
4. Adds the CIS-to-wording foreign key, document-type check, and non-self relationship check
   only when the scoped public-table constraints are absent.
5. Adds a trigger requiring every relationship target to be a `POLICY_WORDING` row.
6. Creates the single source-identity index and supporting product/relationship indexes.

The relationship trigger also locks a transaction-scoped advisory key for the referenced
document. This serializes relationship inserts/updates with attempts to change a referenced
wording document's type, preventing the relevant concurrent check-then-change race without
locking the whole table.

All catalog existence checks are scoped to `public.policy_documents` (or the exact public
table for trigger checks). The migration uses ordinary transactional DDL and does not use
`CREATE INDEX CONCURRENTLY`. It does not drop, rebuild, or replace HNSW or GIN indexes.

Run it atomically with:

```sh
psql --set ON_ERROR_STOP=1 --single-transaction \\
  --file=sql/003_real_document_schema_compatibility.sql \\
  "$DATABASE_URL"
```

It does not update or delete policy documents, chunks, embeddings, Silver/Platinum rows,
or any real PDF/CIS records.

## Existing historical data protection

The migration contains no data-removal statement. Existing Platinum and Silver
`policy_documents` rows and their `policy_chunks` remain unchanged. Existing chunk indexes,
including HNSW and GIN indexes, are not dropped or rebuilt.

The ingestion implementation is source-restricted to the seven registered PDFs and does
not discover or ingest the historical Markdown fixtures.

## Validation

After the migration correction, these checks passed without database access:

- `npm run typecheck`
- `npm run test:ingestion` — 5 passed
- `npm run test:retrieval` — 2 passed

No live schema assertion is made. Before applying the migration, an operator must inspect
the actual catalog for existing constraints/indexes and verify that the named target
database is the intended PostgreSQL 17 database.

## Remaining manual steps

1. Review `sql/003_real_document_schema_compatibility.sql` against the live catalog.
2. Apply the additive migration through the approved database process.
3. Verify columns, constraints, indexes, and the existing cascade after migration.
4. Only then run the Phase 05 ingestion command in a database-connected environment.
