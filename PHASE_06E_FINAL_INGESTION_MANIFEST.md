# Phase 06E — Final Seven-PDF Ingestion Manifest

Date: 2026-12-03  
Scope: read-only production preflight. No PostgreSQL connection, ingestion, PDF modification, registry modification, or chunk modification was performed.

## Recommendation

**NO-GO until the ICICI registry metadata decision is resolved.**

All seven approved PDFs exist, hashes match the prior audits, active discovery returns exactly seven files, and the ingestion pipeline is structurally ready. However, `ICICI.pdf` has verified identity evidence in the PDF and audit reports but still has `null` insurer, product, and UIN in the source registry. Ingesting now would persist incomplete ICICI metadata. This manifest does not silently change that metadata.

After an explicit registry decision for ICICI, the proposed sequence and expected counts below are ready for the ingestion phase.

## Final source manifest

| Sequence | PDF | Exists | SHA-256 | Type | Insurer | Product | UIN | Variant | Pages | Expected chunks | Relationship |
|---:|---|:---:|---|---|---|---|---|---|---:|---:|---|
| 1 | `Aditya Birla.pdf` | Yes | `83bc85d8b8c0b0951da5207fcd12e5762905fc5cf1828f2ba63468c2ea9b38a0` | `POLICY_WORDING` | Aditya Birla Health Insurance Co. Limited | Activ One | `ADIHLIP27048V022627` | null | 56 | 344 | Standalone |
| 2 | `Adityabirla CIS.pdf` | Yes | `e42b2df15861efea9ef62a39d6f3504b4d69ed44986eee050813936229791a45` | `CUSTOMER_INFORMATION_SHEET` | Aditya Birla Health Insurance Co. Limited | Activ One | `ADIHLIP27048V022627` | `VYTL` | 7 | 24 | Standalone; unlinked |
| 3 | `HDFC.pdf` | Yes | `bb14e4ff5caabaf542462573e4aa198f864b84d5114359155c2cc59126a2e9bb` | `POLICY_WORDING` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | `HDFHLGP24095V032425` | null | 87 | 349 | Standalone |
| 4 | `hdfc CIS.pdf` | Yes | `f6a74ec210d992a70a861720342a6272319a87fffab85becd50e71285c468977` | `CUSTOMER_INFORMATION_SHEET` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | `HDFHLGP24095V032425` | null | 16 | 127 | Link to `HDFC.pdf` |
| 5 | `ICICI.pdf` | Yes | `b5425731688630ea194018b1c195ee6d313a27d06316d73b10811a187f81d8dc` | `POLICY_WORDING` | Registry: null; PDF audit: ICICI Lombard | Registry: null; PDF audit: Complete Health Insurance Policy Wording | Registry: null; PDF page 1: `ICIHLIP25035V082425` | null | 63 | 248 | Standalone |
| 6 | `SBI.pdf` | Yes | `2ad203efdb129ccd288a3598c53ada687b8789d2a3a30ae621e1e802e11541a0` | `POLICY_WORDING` | SBI General Insurance Company Limited | SBI General Health Alpha | `SBIHLIP26038V012526` | null | 37 | 327 | Standalone |
| 7 | `SBI CIS.pdf` | Yes | `a6239d4de8c602518622c3f542b30a8d54aba743eeda0a99d1e37c138381e06d` | `CUSTOMER_INFORMATION_SHEET` | SBI General Insurance Company Limited | SBI General Health Alpha | `SBIHLIP26038V012526` | null | 9 | 66 | Link to `SBI.pdf` |

The hash, page, and chunk values were recalculated locally. Every PDF produced one page text object per PDF page and zero invalid page metadata entries in the expected chunks.

## Relationship decisions

Verified relationships to insert:

1. `hdfc CIS.pdf` → `HDFC.pdf`
2. `SBI CIS.pdf` → `SBI.pdf`

Explicitly unverified and must remain null:

- `Adityabirla CIS.pdf` → no related wording document. `VYTL` compatibility with the `Aditya Birla.pdf` wording is not verified; matching UIN is not sufficient.

No ICICI CIS is in the approved source set. Aditya Birla, HDFC, and SBI wording PDFs remain standalone wording sources unless a CIS relationship is explicitly listed above.

## Expected database result

Assuming an empty `policy_documents` and `policy_chunks` database as recorded by the preceding phases:

| Object | Expected count |
|---|---:|
| `policy_documents` | 7 |
| `policy_chunks` | 1,485 |
| non-null embeddings | 1,485 |
| `POLICY_WORDING` documents | 4 |
| `CUSTOMER_INFORMATION_SHEET` documents | 3 |
| CIS relationships | 2 |
| total source pages | 275 |

Chunk arithmetic: 344 + 24 + 349 + 127 + 248 + 327 + 66 = 1,485.

Each chunk is expected to carry `metadata.page` and `metadata.pageEnd`. The embedding implementation normalizes vectors and asserts 768 dimensions, matching `policy_chunks.embedding vector(768)`.

## Proposed ingestion sequence

The application currently processes wording documents before CIS documents internally. The explicit safe sequence is:

1. `Aditya Birla.pdf` — insert wording document and chunks.
2. `HDFC.pdf` — insert wording document and chunks.
3. `ICICI.pdf` — insert standalone wording document and chunks, after resolving registry metadata.
4. `SBI.pdf` — insert wording document and chunks.
5. `Adityabirla CIS.pdf` — insert CIS with `related_wording_document_id = NULL`.
6. `hdfc CIS.pdf` — resolve `HDFC.pdf` by document type and filename, then insert the verified relationship.
7. `SBI CIS.pdf` — resolve `SBI.pdf` by document type and filename, then insert the verified relationship.

This order ensures referenced wording rows exist before the two related CIS rows are inserted. The database composite foreign key and relationship trigger then validate that a related document is a `POLICY_WORDING` row.

## Pipeline preflight review

### Confirmed controls

- Active discovery is an allowlist: only `.pdf` files present in `PDF_METADATA` are returned. Current active discovery returns exactly the seven manifest files.
- Markdown lesson fixtures are not returned by `listPolicyFiles()` or active discovery. The retired fictional names are not active production sources.
- Source identity is `(document_type, source_filename)` and is protected by `policy_documents_source_identity_idx` for non-null filenames.
- Unchanged documents are skipped when document type, source filename, and content hash match.
- Forced/replacement ingestion preserves the document ID, deletes only that document’s chunks, and re-inserts chunks transactionally.
- Wording rows are processed before CIS rows, and related wording lookup requires `document_type = 'POLICY_WORDING'`.
- Page-level provenance is stored in chunk JSON metadata as `page` and `pageEnd`.
- Embedding dimensions are checked in code and normalized to 768 dimensions before storage.
- Document type, source filename, page count, insurer, product, variant, UIN, content hash, extraction status, and relationship ID are persisted by the ingestion SQL.
- Per-document writes use `BEGIN`, `COMMIT`, and `ROLLBACK`; a failed document transaction does not commit its partial chunks.

### Remaining risks and gaps

1. **ICICI metadata is incomplete in the registry.** The PDF audit verified page-1 identity, but `src/ingestion/policy-file.ts` still intentionally has null ICICI metadata. Resolve this explicitly before ingestion.
2. **Relationship verification is application metadata, not a complete product-variant proof.** The current validator checks insurer, product, and UIN, and only compares variants when both sides provide a variant. This is adequate for the two already verified relationships, but it must not be used to infer Aditya Birla VYTL compatibility.
3. **PDF text is intentionally flattened.** Page metadata is preserved, but table column relationships are not represented as structured fields. The ICICI visual audit found no confirmed extraction error; its warning pages 1 and 40 and page-56 source-layout note should remain in the ingestion review record.
4. **Retry/concurrency behavior still relies on the database unique index.** The pre-check and transactional `FOR UPDATE` make normal retries safe, while the unique source-identity index prevents duplicate committed documents. A concurrent first insert can still surface a unique-violation error rather than automatically retrying.
5. **The expected counts are local extraction/chunk counts, not database results.** They must be verified after an approved ingestion run; no database inspection was performed in this preflight.

## Production-source boundary

Exactly these seven PDFs are eligible production sources:

```text
Aditya Birla.pdf
Adityabirla CIS.pdf
HDFC.pdf
hdfc CIS.pdf
ICICI.pdf
SBI.pdf
SBI CIS.pdf
```

The two historical Markdown fixtures are excluded from discovery, ingestion, and retrieval. No other local PDF is eligible through the active registry.

## Gate for the actual ingestion phase

**NO-GO currently.** Before proceeding, explicitly decide whether to populate the already verified ICICI insurer/product/UIN values in the registry. Once that decision is made and the registry is reviewed, the seven-file sequence, relationship decisions, and expected counts in this manifest are ready for execution.
