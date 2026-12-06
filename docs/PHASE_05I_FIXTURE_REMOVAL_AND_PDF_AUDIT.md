# Phase 05I fictional fixture removal and real-PDF audit

## 1. Database connection and safety

The audit connected through the existing `DATABASE_URL` to:

| Field | Value |
|---|---|
| Database | `insurance_policy` |
| User | `vishwa` |
| PostgreSQL | 17.11 (`server_version_num = 170011`) |
| Host / port | `localhost:5432` |

No migration, ingestion, database reset, or PDF modification was performed. Migration 003
was not applied.

## 2. Deleted fictional database records

Before deletion, exact identity and dependency checks found:

| Identity | Document UUID | Title | Content hash | Chunks | Embeddings |
|---|---|---|---|---:|---:|
| `PLATINUM / FR / 2026.1` | `b908ce9a-1f13-47f8-a12a-dcd8ccb31740` | Platinum Health Plan (France) | `67925205e7b12d0ed279c2bab4a1d01fafc225c5e2bbc1576dbcc7b64a502553` | 9 | 9 |
| `SILVER / FR / 2026.1` | `3312ffd2-4ab7-4f69-9b07-91a5833d5adc` | Silver Health Plan (France) | `d0d74743145772f9d576037b7a74984039bee2095836208f8a0398945b37810e` | 11 | 11 |

Deletion was executed in one transaction using the exact `(plan_code, jurisdiction,
version)` identities. The existing foreign key was verified as:

```text
policy_chunks.document_id REFERENCES policy_documents(id) ON DELETE CASCADE
```

Deleted:

- 2 `policy_documents` rows
- 20 associated `policy_chunks` rows
- 20 associated non-null embeddings

Post-delete assertions passed:

- Both target identities return zero rows.
- Zero policy documents remain.
- Zero policy chunks remain.
- Zero embeddings remain.
- Zero orphan chunks remain.
- No unrelated policy rows or chunks existed or were changed.
- Existing HNSW, GIN, document, primary-key, and legacy schedule indexes remain present.

## 3. Project fixture/seed data found before outside-database cleanup

The fictional source files remain in the project and were not deleted in this phase:

- `policies/platinum-fr-2026.md`
- `policies/silver-fr-2026.md`

Historical or test references remain in README/lesson material, retrieval evaluation data,
LLM/graph probes, and the retired-fictional guard in `src/ingestion/policy-file.ts`.
Active PDF discovery does not include them, and `listPolicyFiles()` returns no active
Markdown sources. They should be removed or relabeled in a separately reviewed fixture
cleanup because this audit was scoped to database deletion and did not modify ingestion
implementation or historical teaching material.

## 4. Seven-PDF audit

The files all exist locally. Hashes below are SHA-256 hashes of the original PDF bytes.
Local extraction/chunk smoke testing was read-only; it did not write to PostgreSQL.

| PDF | Source file exists | Database record | Chunks | Embeddings | Status |
|---|---|---|---:|---:|---|
| `Aditya Birla.pdf` | Yes | No | 0 | 0 | Not ingested |
| `Adityabirla CIS.pdf` | Yes | No | 0 | 0 | Not ingested |
| `HDFC.pdf` | Yes | No | 0 | 0 | Not ingested |
| `hdfc CIS.pdf` | Yes | No | 0 | 0 | Not ingested |
| `ICICI.pdf` | Yes | No | 0 | 0 | Not ingested |
| `SBI.pdf` | Yes | No | 0 | 0 | Not ingested |
| `SBI CIS.pdf` | Yes | No | 0 | 0 | Not ingested |

### Source metadata and local extraction

| PDF | Type | Insurer / product | Variant / UIN | SHA-256 | Pages | Local chunks | Page metadata |
|---|---|---|---|---|---:|---:|---|
| `Aditya Birla.pdf` | `POLICY_WORDING` | Aditya Birla Health Insurance Co. Limited / Activ One | Unspecified / `ADIHLIP27048V022627` | `83bc85d8b8c0b0951da5207fcd12e5762905fc5cf1828f2ba63468c2ea9b38a0` | 56 | 344 | Present on all chunks |
| `Adityabirla CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | Aditya Birla Health Insurance Co. Limited / Activ One | `VYTL` / `ADIHLIP27048V022627` | `e42b2df15861efea9ef62a39d6f3504b4d69ed44986eee050813936229791a45` | 7 | 24 | Present on all chunks |
| `HDFC.pdf` | `POLICY_WORDING` | HDFC ERGO General Insurance Company Limited / HDFC ERGO Group Health Insurance | Unspecified / `HDFHLGP24095V032425` | `bb14e4ff5caabaf542462573e4aa198f864b84d5114359155c2cc59126a2e9bb` | 87 | 349 | Present on all chunks |
| `hdfc CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | HDFC ERGO General Insurance Company Limited / HDFC ERGO Group Health Insurance | Unspecified / `HDFHLGP24095V032425` | `f6a74ec210d992a70a861720342a6272319a87fffab85becd50e71285c468977` | 16 | 127 | Present on all chunks |
| `ICICI.pdf` | `POLICY_WORDING` | ICICI Lombard / Complete Health Insurance Policy Wording | Unspecified / `ICIHLIP25035V082425` observed on page 1; registry metadata remains unverified | `b5425731688630ea194018b1c195ee6d313a27d06316d73b10811a187f81d8dc` | 63 | 248 | Present on all chunks |
| `SBI.pdf` | `POLICY_WORDING` | SBI General Insurance Company Limited / SBI General Health Alpha | Unspecified / `SBIHLIP26038V012526` | `2ad203efdb129ccd288a3598c53ada687b8789d2a3a30ae621e1e802e11541a0` | 37 | 327 | Present on all chunks |
| `SBI CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | SBI General Insurance Company Limited / SBI General Health Alpha | Unspecified / `SBIHLIP26038V012526` | `a6239d4de8c602518622c3f542b30a8d54aba743eeda0a99d1e37c138381e06d` | 9 | 66 | Present on all chunks |

The extractor emitted `TT: undefined function: 21` warnings for ICICI, but returned all 63
pages and page-aware chunks. This requires human review before production reliance on
affected table/glyph content.

## 5. Database ingestion findings

The live database currently has only the legacy `policy_documents` columns:

```text
id, plan_code, jurisdiction, version, title,
effective_from, effective_to, content_hash
```

The Phase 05 metadata columns are absent, including `document_type`, `source_filename`,
`page_count`, and `related_wording_document_id`. The source-identity index and CIS
relationship constraints are also absent. The chunk table has `vector(768)`, but contains
zero rows after the fictional cleanup.

Therefore:

- No real PDF has a PostgreSQL document record.
- No real PDF has database chunks or embeddings.
- No page-level citation metadata has been persisted.
- No CIS-to-wording relationship is stored in PostgreSQL.
- Local code declares HDFC CIS → HDFC wording and SBI CIS → SBI wording as verified.
- Aditya Birla CIS remains intentionally unlinked because `VYTL` compatibility is unresolved.
- ICICI has no CIS source file.

## 6. Required next steps

1. Review and apply `sql/003_real_document_schema_compatibility.sql` using the approved
   atomic procedure; do not run it implicitly through an unreviewed migration path.
2. Verify the new metadata columns, generated discriminator, source-identity index, simple
   and composite CIS foreign keys, and existing chunk indexes.
3. Resolve/update ICICI metadata only after the extracted page-1 identifiers are audited.
4. Run the Phase 05 PDF ingestion pipeline once database schema validation passes.
5. Re-audit document counts, hashes, page counts, chunk counts, 768-dimensional embeddings,
   page metadata, and HDFC/SBI relationships.
6. Separately remove or relabel the remaining project fixture files and references after
   reviewing the historical lesson/test impact.

Recommended next phase: apply and verify migration 003, then run a controlled seven-PDF
ingestion with post-ingestion citation and relationship validation. Do not reintroduce the
deleted Platinum or Silver database records.
