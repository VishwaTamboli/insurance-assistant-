# Phase 07B-5 — Real Indian Insurance Evaluation with Groq Audit

The unchanged 12-question dataset in `src/eval/real-pdf-questions.ts` was run through
the existing resolver, hybrid retrieval, Gemini research path, Groq `auditDraft`, and
response citation mapping. No source code, database, PDFs, ingestion data, or questions
were modified.

## Per-question results

| ID | Selected document | Retrieval / expected page | Answer correctness | Citations | Unsupported claims | Result / reason |
|---|---|---|---|---|---|---|
| AB-W-01 | `Aditya Birla.pdf` (`e1d2ec64…`) | FAIL — final evidence cited p. 24; expected fact is p. 21 | PARTIAL — says “earliest possible” and leaves the 72-hour fact unanswered | PASS identity/page metadata; wrong fact page | 0 observed | FAIL — incomplete answer |
| AB-W-02 | `Aditya Birla.pdf` (`e1d2ec64…`) | FAIL — final evidence pages did not include expected p. 21 | FAIL — fallback returned unrelated quoted fragments | PASS identity/page metadata; irrelevant citations | 0 quote-invalid; answer irrelevant | FAIL |
| AB-CIS-01 | `Adityabirla CIS.pdf` (`561dc5ba…`) | PASS — p. 3 retrieved | PARTIAL — related wording states 30 days except accident | PASS — `Adityabirla CIS.pdf`, p. 3 | 0 observed | FAIL final status — Groq quota caused human review |
| HDFC-W-01 | `HDFC.pdf` (`baebe9d1…`) | FAIL — final evidence did not include expected p. 27 | FAIL — did not establish maternity period | PASS identity/page metadata; not expected fact page | 0 observed | FAIL |
| HDFC-W-02 | `HDFC.pdf` (`baebe9d1…`) | PASS — p. 46 retrieved | PARTIAL — related wording contains 90 days and 30 days | PASS — `HDFC.pdf`, p. 46 | 0 observed | FAIL final status — Groq quota |
| HDFC-CIS-01 | `hdfc CIS.pdf` (`093f7771…`) | PASS — p. 11 retrieved | PASS — correctly states INR 2,000 limit | PASS — filename/type/page and related CIS metadata | 0 observed | PASS |
| ICICI-W-01 | `ICICI.pdf` (`83e8c9ea…`) | FAIL — final evidence did not include expected p. 42 | FAIL — did not establish 24-month exclusion | PASS identity/page metadata; not expected fact page | 0 observed | FAIL |
| ICICI-W-02 | `ICICI.pdf` (`83e8c9ea…`) | PASS — p. 44 retrieved | PARTIAL — related wording contains the 30-day rule and accident exception | PASS — `ICICI.pdf`, p. 44 | 0 observed | FAIL final status — Groq quota |
| ICICI-W-03 | `ICICI.pdf` (`83e8c9ea…`) | PASS — p. 60 retrieved | PARTIAL — related wording lists the required claim documents | PASS — `ICICI.pdf`, p. 60 | 0 observed | FAIL final status — Groq quota |
| SBI-W-01 | `SBI.pdf` (`58b40356…`) | FAIL — final evidence did not include expected p. 25 | FAIL — did not establish the 15-day settlement period | PASS identity/page metadata; not expected fact page | 0 observed | FAIL |
| SBI-W-02 | `SBI.pdf` (`58b40356…`) | PASS — p. 25 retrieved | PARTIAL — related wording contains all three timelines | PASS — `SBI.pdf`, p. 25 | 0 observed | FAIL final status — Groq quota |
| SBI-CIS-01 | `SBI CIS.pdf` (`53ea5c…`) | PASS — selected CIS; no customer-specific source expected | PASS — correctly routed to human review without inventing premium/sum insured | PASS — retrieved CIS metadata | 0 observed | PASS safe unsupported handling |

## Summary

- Document resolution: **12/12 correct**.
- Source identity and page metadata: **12/12 valid**.
- Expected fact page present in final pipeline evidence: **7/12**.
- Fully correct final answers: **2/12** (`HDFC-CIS-01`, `SBI-CIS-01`).
- Partial factual support in human-review context: **5/12**.
- Clear answer failures or irrelevant evidence: **5/12** (`AB-W-01`, `AB-W-02`,
  `HDFC-W-01`, `ICICI-W-01`, `SBI-W-01`).
- Quote-invalid or demonstrably invented claims: **0 observed**. The code-level quote
  guard held; human-review related wording was quote-validated. This does not mean every
  audited semantic claim passed.

## Groq audit behavior

The first three audit calls completed with Groq. Subsequent calls returned HTTP 429 quota
errors. The new error handling worked: affected runs immediately returned `reject`, routed
to human review, and did not hang or endlessly retry. Consequently, this run is a valid
pipeline safety/retrieval evaluation but not a complete semantic answer-quality benchmark;
quota must be restored before using the 12-question scores as a stable production metric.

## Main findings

The resolver and citation identity path are correct. Retrieval ranking is insufficient
for several targeted facts, and the fallback researcher can produce irrelevant but
quote-valid fragments when the target page is not retrieved. The audit provider correctly
prevents those cases from becoming confirmed answers once quota is exhausted.
