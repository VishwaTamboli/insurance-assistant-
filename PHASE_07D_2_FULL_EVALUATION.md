# Phase 07D-2 — Full Real Indian Insurance Evaluation

All 12 existing questions in `src/eval/real-pdf-questions.ts` were run through the
complete pipeline with Phase 07C-2 expansion, Gemini research, Groq
`openai/gpt-oss-120b` audit, and the optimized audit prompt. No source code, database,
PDF, ingestion data, or evaluation question was modified.

| ID | Selected document | Expected page retrieval | Final answer correctness | Citation correctness | Unsupported claims | Audit / provider result |
|---|---|---|---|---|---|---|
| AB-W-01 | `Aditya Birla.pdf` (`e1d2ec64…`) | PASS — p. 21 in sources | PASS — correctly states 72 hours | FAIL — final citation points to p. 1 instead of p. 21 | None observed | PASS, Groq audit pass 0.95 |
| AB-W-02 | `Aditya Birla.pdf` (`e1d2ec64…`) | PASS — p. 21 | PASS — claim-document list is correct | PASS — p. 21 | None observed | PASS, Groq audit pass 0.95 |
| AB-CIS-01 | `Adityabirla CIS.pdf` (`561dc5ba…`) | PASS — p. 3 | PASS — 30 days, accident exception, first-year/renewal limits | PASS — p. 3 | None observed | Revise then pass, Groq final pass 0.95 |
| HDFC-W-01 | `HDFC.pdf` (`baebe9d1…`) | PASS — p. 27 | FAIL — returned irrelevant maternity fragments, not the 48-month answer | PARTIAL/FAIL — p. 27 plus irrelevant p. 83/p. 62 citations | No fabricated fact, but relevance failure | Groq audit pass 0.95 |
| HDFC-W-02 | `HDFC.pdf` (`baebe9d1…`) | PASS — p. 46 | PASS — 90-day waiting and 30-day survival periods | PASS — p. 46 | None observed | PASS, Groq audit pass 0.95 |
| HDFC-CIS-01 | `hdfc CIS.pdf` (`093f7771…`) | PASS — p. 11 | PASS — INR 2,000 road-ambulance limit | PASS — p. 11 | None observed | PASS, Groq audit pass 0.95 |
| ICICI-W-01 | `ICICI.pdf` (`83e8c9ea…`) | PASS — p. 42 | PASS — 24-month PED exclusion | PASS — p. 42 | None observed | PASS, Groq audit pass 0.95 |
| ICICI-W-02 | `ICICI.pdf` (`83e8c9ea…`) | PASS — p. 44 | PASS — 30-day illness rule and accident exception | PASS — p. 44 | None observed | PASS, Groq audit pass 0.95 |
| ICICI-W-03 | `ICICI.pdf` (`83e8c9ea…`) | PASS — p. 60 | PARTIAL — related wording listed the correct documents, but final status was human review | PASS — p. 60 | None; quote validation held | **Groq HTTP 429**, immediate reject/human review |
| SBI-W-01 | `SBI.pdf` (`58b40356…`) | PASS — p. 25 | PASS — 15-day settlement/rejection period | FAIL — final citation points to p. 1 instead of p. 25 | None observed | PASS, Groq audit pass 0.95; Gemini research retried after 429 |
| SBI-W-02 | `SBI.pdf` (`58b40356…`) | PASS — p. 25 | PASS — emergency, planned, and reimbursement timelines | PASS — p. 25 | None observed | PASS, Groq audit pass 0.95; Gemini research retried after 429 |
| SBI-CIS-01 | `SBI CIS.pdf` (`53ea5c…`) | N/A — intentionally unavailable customer-specific fact | FAIL — returned irrelevant fragments instead of clearly refusing | FAIL — citations were retrieved but did not support the requested personal values | No personal premium/sum-insured fabricated; unsafe irrelevant output | Groq audit pass 0.95 |

## Summary

- Correct document selection: **12/12**.
- Expected answer pages retrieved: **11/11 answerable questions**.
- Fully correct final answers: **9/12**.
- Partial answer: **1/12** (ICICI-W-03, correct related wording but human review).
- Answer failures: **2/12** (HDFC-W-01 relevance failure; SBI-CIS-01 unsupported-question handling).
- Citation correctness: **8/12** fully correct. AB-W-01 and SBI-W-01 had correct evidence
  pages in `sources` but the final citation mapper selected page 1; HDFC-W-01 and
  SBI-CIS-01 had retrieved but non-supporting/irrelevant final citations.
- Explicit fabricated policy or customer claims: **0 observed**. Two cases still had
  unsafe relevance behavior despite the quote guard.

## Provider behavior

Groq returned HTTP 429 for ICICI-W-03. The configured handler stopped that audit without
retrying the audit call, returned a reject/human-review result, and continued the overall
evaluation safely. Gemini research also encountered HTTP 429s during SBI-W-01 and
SBI-W-02; the existing graph retry policy eventually completed those research steps.

The optimized auditor prompt logged approximately 272–1,704 tokens for successful cases
and preserved strict quote validation. Remaining quality issues are citation-hit
disambiguation and relevance handling for unsupported/fallback answers, not document
resolution or page retrieval.
