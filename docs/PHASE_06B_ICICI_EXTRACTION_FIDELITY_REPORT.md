# Phase 06B — ICICI PDF Extraction Fidelity Audit

Date: 2026-12-02  
Source: `policies/ICICI.pdf`  
Scope: read-only inspection; no PostgreSQL access, ingestion, source-PDF changes, or extraction-code changes.

## Decision

**FAIL for production ingestion readiness; PASS for basic text and citation coverage.**

The extraction is complete enough for a controlled diagnostic preview, but the TrueType warning on pages 1 and 40 and the absence of an independent visual/table comparison prevent approval for production ingestion. Re-extract or manually review those pages with a renderer/table-capable extractor before relying on numerical or table-derived answers.

## Warning source and affected pages

The project uses `unpdf@1.9.1`, whose bundled PDF.js parser emits the warning from its TrueType sanitizer (`checkInvalidFunctions`):

`TT: undefined function: 21`

The warning means a TrueType instruction program references function ID 21 without a corresponding definition. It is a font-program validation warning, not a PostgreSQL or application error.

Loading each page independently and capturing warnings identified:

| Page | Warning | Severity | Observed text consequence |
|---:|---|---|---|
| 1 | `TT: undefined function: 21` | Medium | No missing text detected in the contents page; UIN, title, headings, and page references are present. |
| 40 | `TT: undefined function: 21` | Medium | No replacement characters or empty text; the Super Loyalty Bonus and Sum Insured Protector text/table headings are present. |
| 2–39, 41–63 | None | None observed | No warning emitted during page-isolated text extraction. |

The warning is therefore page-identifiable, but it does not identify a specific glyph or table cell. It is associated with font sanitization while those pages are first parsed.

## Page and chunk coverage

| Check | Result |
|---|---|
| PDF page count | 63 |
| Extracted page objects | 63 |
| Empty pages | 0 |
| Pages with fewer than 250 extracted characters | 0 |
| Local chunks from the current pipeline | 248 |
| Pages represented in chunks | 63/63 |
| Invalid or missing `page` / `pageEnd` metadata | 0 |
| Replacement characters (`U+FFFD`) | 0 detected |
| Control-character corruption | 0 detected |

The current implementation in `src/ingestion/pdf-text.ts` preserves one page object per source page. `src/ingestion/chunk.ts` preserves page provenance in chunk metadata; no database ingestion was performed.

## Content comparison findings

The original PDF was inspected through its embedded page text operators using PDF.js, and the same page text was passed through the project extractor and chunker. This is a structural comparison, not a visual rendering comparison.

### Page 1

- Contains `ICICI LOMBARD COMPLETE HEALTH INSURANCE POLICY WORDING`.
- Contains UIN `ICIHLIP25035V082425` and `Page 1 of 63`.
- Contents headings and referenced page numbers are present in order, including Policy Schedule, Benefits, Basic Cover, Optional Covers, and Maternity Cover.
- No replacement characters, empty text result, or obvious duplicated full-page content was observed.

### Page 40

- Contains the continuation of the optional-cover material, including the voluntary co-payment text and section 12, `Super Loyalty Bonus`.
- Extracted numerical values include `5L to 10L`, `15L to 50L`, `100%`, and `200%`.
- Section 13, `Sum Insured Protector`, and its table headings are present at the page end; the table continues onto page 41, where the numerical examples are present.
- No replacement characters, empty text result, or obvious ordering break was observed.

### Other high-risk content

Pages 3–4 (policy schedule), 19–22 (wellness tables), 40–41 (optional-cover tables), and 47, 58–60 (claims/exclusions and administration) all returned non-empty, page-labelled text. The extracted text includes headings, percentages, monetary values, waiting-period language, exclusions, and claim time limits. No definite missing or corrupted value was established by the available structural comparison.

## Limitations and required follow-up

The environment has no independent Poppler/MuPDF renderer or second PDF text/table extractor installed. Consequently, this audit cannot prove that every visually rendered table cell, special glyph, alignment relationship, or symbol is faithfully represented. In particular, the TrueType warning could affect glyph rendering without changing the extracted strings.

Before production ingestion:

1. Re-extract or visually review pages 1 and 40 with a renderer and a second extraction path.
2. Compare the table-heavy pages 3–4, 19–22, 40–41, and claims/exclusion pages 47, 58–60 against rendered originals, especially amounts, percentages, symbols, and row/column ordering.
3. If any discrepancy is found, retain page images or corrected page text as the reviewed extraction source; do not silently rely on the current extraction.

No database records, source PDFs, generated chunks, or implementation files were modified by this audit.
