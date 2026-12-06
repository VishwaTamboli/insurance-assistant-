# Phase 06A Seven-PDF Source Registry Audit

## Readiness decision

**NOT READY for ingestion.** All seven source files and hashes are stable, but two review
items remain: ICICI registry metadata is still unset despite identifiers visible in the PDF,
and Aditya Birla CIS variant `VYTL` is not verified as equivalent to the wording document.
ICICI also requires manual review of table/glyph fidelity after the extraction warning.

No registry, PDF, database object, or database record was modified. No ingestion was run.

## Source registry and hash audit

All seven approved PDFs exist. Every current SHA-256 hash matches the previously recorded
Phase 05I hash.

| PDF | Exists | Type | Insurer | Product | Variant | UIN | Relationship metadata | Hash status |
|---|---|---|---|---|---|---|---|---|
| `Aditya Birla.pdf` | Yes | `POLICY_WORDING` | Aditya Birla Health Insurance Co. Limited | Activ One | Unspecified | `ADIHLIP27048V022627` | No CIS relationship | MATCH |
| `Adityabirla CIS.pdf` | Yes | `CUSTOMER_INFORMATION_SHEET` | Aditya Birla Health Insurance Co. Limited | Activ One | `VYTL` | Unverified; no wording link | MATCH |
| `HDFC.pdf` | Yes | `POLICY_WORDING` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | Unspecified | `HDFHLGP24095V032425` | Wording target for HDFC CIS | MATCH |
| `hdfc CIS.pdf` | Yes | `CUSTOMER_INFORMATION_SHEET` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | Unspecified | `HDFHLGP24095V032425` | Verified → `HDFC.pdf` | MATCH |
| `ICICI.pdf` | Yes | `POLICY_WORDING` | Registry unset | Registry unset | Unspecified | Registry unset | MATCH |
| `SBI.pdf` | Yes | `POLICY_WORDING` | SBI General Insurance Company Limited | SBI General Health Alpha | Unspecified | `SBIHLIP26038V012526` | Wording target for SBI CIS | MATCH |
| `SBI CIS.pdf` | Yes | `CUSTOMER_INFORMATION_SHEET` | SBI General Insurance Company Limited | SBI General Health Alpha | Unspecified | `SBIHLIP26038V012526` | Verified → `SBI.pdf` | MATCH |

Current hashes:

```text
Aditya Birla.pdf      83bc85d8b8c0b0951da5207fcd12e5762905fc5cf1828f2ba63468c2ea9b38a0
Adityabirla CIS.pdf   e42b2df15861efea9ef62a39d6f3504b4d69ed44986eee050813936229791a45
HDFC.pdf              bb14e4ff5caabaf542462573e4aa198f864b84d5114359155c2cc59126a2e9bb
hdfc CIS.pdf          f6a74ec210d992a70a861720342a6272319a87fffab85becd50e71285c468977
ICICI.pdf             b5425731688630ea194018b1c195ee6d313a27d06316d73b10811a187f81d8dc
SBI.pdf               2ad203efdb129ccd288a3598c53ada687b8789d2a3a30ae621e1e802e11541a0
SBI CIS.pdf           a6239d4de8c602518622c3f542b30a8d54aba743eeda0a99d1e37c138381e06d
```

## ICICI findings

Page 1 directly contains:

- `ICICI LOMBARD COMPLETE HEALTH INSURANCE POLICY WORDING`
- UIN `ICIHLIP25035V082425`
- 63-page document marker

The registry currently leaves ICICI insurer, product, and UIN as `NULL`; these values should
be manually verified and then updated in a separately approved registry change. No metadata
was changed in this audit.

The extractor emitted `TT: undefined function: 21` twice during document extraction. The
warning is emitted by the PDF font/type processing layer and is not tagged to a particular
page. Extraction still returned all 63 page objects. Text is present on policy-schedule and
table-heavy pages, including pages 3–4, 19–22, 40–41, and claims/waiting-period sections.
The warning does not indicate missing pages or missing page numbers, but it can affect
specific glyphs or table cells represented by the affected font function.

Recommendation: perform manual visual/text comparison for ICICI policy schedule tables,
benefit tables, currency symbols, and numeric limits before production ingestion. Do not
silently treat the extracted text as fully validated.

## Aditya Birla CIS findings

`Adityabirla CIS.pdf` identifies `Activ One VYTL` on page 1 and shares insurer, product,
and UIN metadata with `Aditya Birla.pdf`. The wording PDF identifies Activ One and the same
UIN, but no `VYTL` occurrence was found in its extracted text. Therefore exact variant
equivalence remains unverified.

The registry correctly sets `relationshipVerified: false` and leaves
`relatedWordingFilename: null`. No relationship should be created until the variant mapping
is confirmed from authoritative documentation.

## HDFC, SBI, and ICICI CIS checks

- HDFC CIS and HDFC wording have exact insurer, product, and UIN matches; the registry marks
  the relationship verified to `HDFC.pdf`.
- SBI CIS and SBI wording have exact insurer, product, and UIN matches; the registry marks
  the relationship verified to `SBI.pdf`.
- No ICICI CIS appears in the seven approved source files or the registry. `ICICI.pdf` must
  remain a standalone `POLICY_WORDING` document until an actual ICICI CIS is supplied and
  audited.

## Unresolved issues and recommended corrections

1. Verify and record ICICI insurer/product/UIN metadata from page 1 and an independent
   authoritative review; the PDF visibly supports `ICICI Lombard`, `Complete Health Insurance
   Policy Wording`, and UIN `ICIHLIP25035V082425`.
2. Manually review ICICI table/glyph fidelity because of the `TT: undefined function: 21`
   warning.
3. Confirm Aditya Birla `VYTL` equivalence before creating a CIS-to-wording relationship.
4. Keep HDFC and SBI relationships as declared; validate them again after ingestion.
5. Do not ingest until these review items are resolved or explicitly accepted with a
   documented exception.
