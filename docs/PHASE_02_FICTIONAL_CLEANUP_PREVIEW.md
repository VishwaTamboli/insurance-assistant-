# Fictional policy cleanup preview

The four obsolete source identities are:

| Source | Identity | Title |
|---|---|---|
| `essential-fr-2026.md` | `ESSENTIAL / FR / 2026.1` | Essential Health Plan (France) |
| `gold-fr-2025.md` | `GOLD / FR / 2025.1` | Gold Health Plan (France) |
| `gold-fr-2026.md` | `GOLD / FR / 2026.1` | Gold Health Plan (France) |
| `gold-us-2026.md` | `GOLD / US / 2026.1` | Gold PPO Plan (United States) |

The four Markdown files have been removed from the source tree. The real PDFs and CIS
documents were not changed. The remaining `silver-fr-2026.md` and
`platinum-fr-2026.md` are historical lesson fixtures and are still fictional; they were
outside this requested deletion scope.

Database deletion is pending because the configured PostgreSQL server was unreachable
from this environment. No UUIDs were assumed and no database mutation was attempted.

After a verified backup and schema/FK inspection, the deletion must be run as one
transaction using the identity predicates below, with `ON DELETE CASCADE` verified against
the live catalog first:

```sql
BEGIN;

SELECT id, plan_code, jurisdiction, version, title, content_hash
FROM policy_documents
WHERE (plan_code, jurisdiction, version) IN (
  ('ESSENTIAL', 'FR', '2026.1'),
  ('GOLD', 'FR', '2025.1'),
  ('GOLD', 'FR', '2026.1'),
  ('GOLD', 'US', '2026.1')
)
ORDER BY plan_code, jurisdiction, version;

-- Abort unless exactly one row exists for each identity and all dependent rows
-- belong to those four document IDs. Capture unrelated counts before DELETE.
-- DELETE FROM policy_documents WHERE ...; -- execute only after the checks pass
-- Verify zero target documents/chunks and unchanged unrelated counts, then COMMIT.
ROLLBACK;
```

The preview is intentionally non-destructive. It does not claim that database records,
chunks, embeddings, or related rows have been removed.
