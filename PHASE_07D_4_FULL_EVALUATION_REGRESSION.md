# Phase 07D-4 Full Real-PDF Evaluation

Run date: 2026-12-03. Corpus and questions were unchanged. The existing pipeline was used with Gemini research and Groq `auditDraft`; no source, database, PDF, ingestion, or evaluation-question files were changed.

## Results

| ID | Document | Expected page retrieved | Final answer | Citation | Audit | Provider issue |
|---|---|---:|---|---|---|---|
| AB-W-01 | Aditya Birla.pdf | Yes — 21 | PASS | PASS — p21 | PASS, 0.95 | — |
| AB-W-02 | Aditya Birla.pdf | Yes — 21 | PASS | PASS — p21 | PASS, 0.95 | — |
| AB-CIS-01 | Adityabirla CIS.pdf | Yes — 3 | PARTIAL — omitted renewal/portability qualification | PASS — p3 | PASS, 0.95 | — |
| HDFC-W-01 | HDFC.pdf | Yes — 27 | FAIL — did not state the 48-month period | PASS, 0.95 | PASS, 0.95 | — |
| HDFC-W-02 | HDFC.pdf | Yes — 46 | PASS | PASS — p46 | PASS, 0.95 | — |
| HDFC-CIS-01 | hdfc CIS.pdf | Yes — 11 | INCONCLUSIVE | PASSABLE — p11/12 evidence | INCONCLUSIVE, 0 | Groq HTTP 429 |
| ICICI-W-01 | ICICI.pdf | Yes — 42 | INCONCLUSIVE | No final citation | INCONCLUSIVE, 0 | Groq HTTP 429 |
| ICICI-W-02 | ICICI.pdf | Yes — 44 | INCONCLUSIVE | Evidence p44, no verified final answer | INCONCLUSIVE, 0 | Groq HTTP 429 |
| ICICI-W-03 | ICICI.pdf | Yes — 60 | PASS | PASS — p60 | PASS, 0.95 | — |
| SBI-W-01 | SBI.pdf | Yes — 25 | PASS | PASS — p25 | PASS, 0.95 | — |
| SBI-W-02 | SBI.pdf | Yes — 25 | PASS | PASS — p25 | PASS, 0.95 | — |
| SBI-CIS-01 | SBI CIS.pdf | Not applicable | PASS — correctly requests schedule/certificate | PASS — no citation | PASS, 0.90 | — |

All 12 selected the expected document. For answerable questions, every expected page was present in retrieval evidence. No unsupported citation was produced for the unavailable customer-specific SBI CIS question.

## Comparison with Phase 07D-2

- Improved: AB-W-01 and SBI-W-01 now cite the exact supporting page rather than page 1, following the Phase 07D-3 citation fix.
- Improved: SBI-CIS-01 now gives the safe generic-CIS limitation and requests the policy schedule/certificate, with no citation; the prior irrelevant-fragment failure is resolved.
- Unresolved: HDFC-W-01 still retrieves page 27 but the generated answer does not state the expected 48-month waiting period.
- Unresolved/inconclusive: HDFC-CIS-01, ICICI-W-01, and ICICI-W-02 were interrupted by Groq HTTP 429 audit responses. They are not classified as answer failures.
- ICICI-W-03, SBI-W-01, and SBI-W-02 completed successfully in this run. The prior Phase 07D-2 ICICI-W-03 Groq-limit interruption did not recur.

## Provider errors

Groq returned HTTP 429 for three audit calls. The application stopped those audits without an endless retry loop and returned human-review/inconclusive results. No repeated retry was performed for those cases. No other provider error was observed in the completed cases.

## Overall assessment

Retrieval and document selection: PASS. Final answer quality: 8 PASS, 1 PARTIAL, 1 FAIL, and 2 INCONCLUSIVE because of provider quota. The next smallest content fix is to ensure HDFC-W-01’s answer includes the directly retrieved 48-month maternity waiting-period statement; the provider quota must be available before conclusively evaluating the three interrupted cases.
