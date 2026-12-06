# Phase 04B PostgreSQL Cleanup Preview

## Status

**Read-only cleanup preview blocked: PostgreSQL access failed.** No database mutation,
migration, backup, ingestion, or Docker operation was performed.

## Connection configuration

The existing `DATABASE_URL` resolves to:

| Field | Value |
|---|---|
| Database | `insurance_policy` |
| User | `vishwa` |
| Host | `localhost` |
| Port | `5432` |
| Password | not present in the URL |

The connection was attempted through the project’s existing Node `pg` configuration with
a five-second connection timeout.

## Exact connection failure

The first read-only identity query could not connect. The client returned:

```text
AggregateError [EPERM]
connect EPERM ::1:5432 - Local (:::0)
connect EPERM 127.0.0.1:5432 - Local (0.0.0.0:0)
```

Because the connection failed before the first `SELECT` completed, no live PostgreSQL
server identity, schema, foreign-key, dependency, target-record, or count result is
available. The following requested facts therefore remain unverified:

- Connected database and PostgreSQL server version
- Foreign keys and delete rules
- Triggers, views, RLS policies, indexes, and other dependents
- Target UUIDs, titles, hashes, dates, document types, and source filenames
- Target chunk and embedding counts
- Unrelated document/chunk counts
- Orphan chunks
- Presence or absence of the seven real PDF/CIS records
- Overlap with any previously removed identities

No claim is made that any target identity exists or is safe to delete.

## Target identities to resolve after access is restored

The read-only query must preserve zero-row identities using a `VALUES` relation and must
resolve records only by `(plan_code, jurisdiction, version)`:

```sql
WITH targets(plan_code, jurisdiction, version) AS (
  VALUES
    ('ESSENTIAL', 'FR', '2026.1'),
    ('GOLD', 'FR', '2025.1'),
    ('GOLD', 'FR', '2026.1'),
    ('GOLD', 'US', '2026.1')
)
SELECT
  t.plan_code,
  t.jurisdiction,
  t.version,
  d.id,
  d.title,
  d.content_hash,
  d.effective_from::text AS effective_from,
  d.effective_to::text AS effective_to,
  d.document_type,
  d.source_filename,
  COUNT(c.id)::int AS chunk_count,
  COUNT(c.embedding)::int AS embedding_count
FROM targets t
LEFT JOIN policy_documents d
  ON d.plan_code = t.plan_code
 AND d.jurisdiction = t.jurisdiction
 AND d.version = t.version
LEFT JOIN policy_chunks c ON c.document_id = d.id
GROUP BY
  t.plan_code, t.jurisdiction, t.version,
  d.id, d.title, d.content_hash,
  d.effective_from, d.effective_to,
  d.document_type, d.source_filename
ORDER BY t.plan_code, t.jurisdiction, t.version;
```

## Required live inspection after connectivity is restored

The first query must be:

```sql
SELECT
  current_database() AS database,
  current_user AS user,
  inet_server_addr()::text AS server_address,
  inet_server_port() AS server_port,
  version() AS server_version,
  current_setting('server_version_num') AS server_version_num,
  current_setting('transaction_read_only') AS transaction_read_only;
```

Then inspect, read-only:

- Foreign keys and `ON DELETE` rules involving `policy_documents` and `policy_chunks`
- All constraints and indexes on both tables
- Non-internal triggers
- Views whose definitions reference either table
- RLS enablement and policies
- All tables with foreign keys referencing either table
- Target chunks, embedding presence, metadata, and any other dependent records
- Orphan chunks using a left join from `policy_chunks` to `policy_documents`
- Total and unrelated document/chunk/embedding counts
- Real PDF/CIS records by their seven exact source filenames
- Fictional identities including `SILVER / FR / 2026.1` and `PLATINUM / FR / 2026.1`

The live catalog, not the repository migration, must determine actual cascading behavior.

## Deletion safety assessment

**Not safe to approve at this time.** The four identities cannot be confirmed, their UUIDs
cannot be resolved, dependencies cannot be inspected, and unrelated-record baselines
cannot be recorded until PostgreSQL connectivity works.

Before any future deletion, the operator must:

1. Restore permitted connectivity to the intended `insurance_policy` database at the
   verified endpoint.
2. Re-run the identity query and all catalog/data inspection queries above.
3. Confirm target rows are fictional records and that no real PDF/CIS record is in scope.
4. Capture unrelated counts and verify all dependent records.
5. Obtain and verify a database backup.
6. Use one transaction with identity-based predicates, assertions, and rollback on any
   mismatch.

The current report contains no actual target records or counts because access failed.
