# Phase 06C — ICICI PDF Visual Verification Report

Date: 2026-12-02  
Source: `policies/ICICI.pdf`  
Scope: read-only rendering and comparison; no database access, ingestion, or source/code/chunk changes.

## Final decision

**PASS with targeted review; full re-extraction is not required.**

The existing extraction preserves the meaning of the reviewed tables, headings, numbers, limits, percentages, and page provenance. The TrueType warning on page 40 has no visible effect in the rendered page. A source-layout ambiguity remains on page 56 and should be called out in any table-sensitive review, but it is not an extraction defect: the embedded text contains the complete two-digit item numbers.

## Pages reviewed

Table-heavy pages were identified from the rendered PDF and its embedded text, including explicit tables, multi-page lists, and numerical schedules:

`3, 4, 15, 19, 20, 21, 26, 40, 41, 51, 52, 54, 55, 56, 57, 61, 62`.

These cover the policy schedule, optional-cover schedule, treatment list, wellness tables, loyalty-bonus examples, zone tables, non-payable-item lists, room/procedure/cost lists, and Ombudsman directory tables.

## Page 1 — identity and glyphs

**PASS.** The rendered page shows:

- `ICICI LOMBARD COMPLETE HEALTH INSURANCE POLICY WORDING`
- UIN `ICIHLIP25035V082425`
- `Page 1 of 63`
- Contents headings and referenced page numbers in the expected order.

No affected or missing glyph was visible. The extracted identity and contents agree with the rendered page.

## Page 40 — TrueType warning

**PASS with warning.** Page 40 emits `TT: undefined function: 21` during PDF.js text loading. The rendered page shows intact text and table lines for:

- section 12, `Super Loyalty Bonus`;
- `5L to 10L` → `100%`;
- `15L to 50L` → `200%`; and
- the section 13 `Sum Insured Protector` table header, which continues on page 41.

Page 41 renders the continuation rows and numerical examples, including `6%`, `Rs. 60,000`, `Rs. 1,20,000`, and `Rs. 2,10,000`. No missing character, substituted glyph, or reordered row was confirmed. The warning is a font-sanitizer diagnostic, not an observed content loss.

## Table comparison findings

| Pages | Visual content | Extraction result | Finding |
|---|---|---|---|
| 3–4 | Policy schedule, insured-person fields, optional covers, premium details | Headings, row labels, cover names, `₹`, and table values/blank fields are present | No confirmed extraction error |
| 15 | Technological-treatment list, rows 1–12 | Row numbers and treatment names are present in order | PASS; source spellings such as `prostrate` and `Bronchical` are preserved |
| 19–22 | Wellness Tables A and B and point limits | Categories, activities, 100/200/250/300/400/500/2400/6000 values and limits are present | PASS |
| 26 | Loyalty-bonus calculation tables | Column headings and values such as `20 Lac`, `50 Lac`, `10 Lac`, and `5 Lac` are present | PASS; layout is flattened, but values are recoverable |
| 40–41 | Super Loyalty Bonus and Sum Insured Protector | Percentages, annual sums, renewal values, and examples are present | PASS; no warning-related visual loss |
| 51–52 | Zone A–D geography and co-payment table | Zone names, jurisdictions, `Nil`, `8%`, and `16%` are present | PASS; extraction loses column alignment but not the values or labels |
| 54–55 | Non-payable list items 1–65 | Item numbers and names are present across the page break | PASS; source wording/typos are preserved |
| 56–57 | Room, procedure, and treatment-cost lists | Embedded text contains complete item numbers and names | See source-layout issue below |
| 61–62 | Ombudsman office/jurisdiction tables | Offices, addresses, jurisdictions, phone numbers, and emails are present | PASS; row/column relationships are flattened but readable |

## Confirmed issue versus visual difference

### Confirmed source-layout ambiguity — page 56

In the rendered original, the narrow serial-number column in List II visually clips two-digit values: entries 10–37 appear as `0`–`9`, then repeat as final digits. The extracted embedded text contains the full sequence `10` through `37`, and the item names remain paired in order. This is a defect or limitation of the source PDF’s visual layout, not a PDF.js extraction corruption.

The page should receive a manual table note or structured review if individual list numbers are cited. No PDF modification is recommended.

### Source wording differences, not extraction errors

Terms such as `prostrate`, `Bronchical`, `SHEILD`, `GAUSE`, `TORNIQUET`, `STERILLIUM`, and `TROLLY COVER` appear in the rendered source and are preserved by extraction. They should not be silently corrected during ingestion.

### Non-semantic visual differences

PDF text extraction flattens table columns and line wrapping. For example, zone descriptions and Ombudsman addresses become sequential text rather than a two-column visual grid. This affects layout, not the presence of the underlying wording, labels, numbers, or percentages.

## Recommendation

Accept the current extraction for controlled ingestion with these safeguards:

1. Preserve page metadata and cite the source page.
2. Add a targeted manual review note for page 56’s clipped serial-number column.
3. Treat table answers as page-grounded text and do not infer column relationships when the flattened text is ambiguous.
4. No full re-extraction is indicated by this visual audit. A second extractor remains optional for independent assurance, not a response to a confirmed extraction failure.

No source PDF, extraction implementation, generated chunk, database object, or database record was modified.
