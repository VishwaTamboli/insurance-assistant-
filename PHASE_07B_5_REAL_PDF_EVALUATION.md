# Phase 07B-5 — Real Indian Insurance Evaluation

This evaluation uses only the seven approved Indian PDF sources and the existing
database embeddings. It does not modify the database, schema, PDFs, ingestion data, or
existing evaluation fixtures.

Dataset: [`src/eval/real-pdf-questions.ts`](src/eval/real-pdf-questions.ts)

## Evaluation questions

| ID | Selected source | Focus | Expected source/page |
|---|---|---|---|
| AB-W-01 | `Aditya Birla.pdf` | Planned-treatment pre-authorisation: 72 hours | `Aditya Birla.pdf`, p. 21 |
| AB-W-02 | `Aditya Birla.pdf` | Reimbursement claim documents | `Aditya Birla.pdf`, p. 21 |
| AB-CIS-01 | `Adityabirla CIS.pdf` | Initial illness waiting period: 30 days, except accident | `Adityabirla CIS.pdf`, p. 3 |
| HDFC-W-01 | `HDFC.pdf` | Maternity waiting period: 48 months unless schedule says otherwise | `HDFC.pdf`, p. 27 |
| HDFC-W-02 | `HDFC.pdf` | Critical illness: 90-day waiting and 30-day survival period | `HDFC.pdf`, p. 46 |
| HDFC-CIS-01 | `hdfc CIS.pdf` | Road ambulance limit: up to INR 2,000 | `hdfc CIS.pdf`, p. 11 |
| ICICI-W-01 | `ICICI.pdf` | Pre-existing disease exclusion: 24 months | `ICICI.pdf`, p. 42 |
| ICICI-W-02 | `ICICI.pdf` | 30-day illness waiting period and accident exception | `ICICI.pdf`, p. 44 |
| ICICI-W-03 | `ICICI.pdf` | Reimbursement claim documents | `ICICI.pdf`, p. 60 |
| SBI-W-01 | `SBI.pdf` | Claim settlement/rejection within 15 days | `SBI.pdf`, p. 25 |
| SBI-W-02 | `SBI.pdf` | Emergency/planned/reimbursement intimation timelines | `SBI.pdf`, p. 25 |
| SBI-CIS-01 | `SBI CIS.pdf` | Customer-specific premium and sum insured unavailable in generic CIS | No supporting page; requires schedule/certificate |

## Retrieval results

The resolver and hybrid search were run read-only with three results per question.

| ID | Database document ID | Returned pages | Source identity | Expected-page retrieval |
|---|---|---|---|---|
| AB-W-01 | `e1d2ec64-ab76-4355-936e-ce17c08ae511` | 1, 20, 19 | PASS | FAIL — p. 21 not in top 3 |
| AB-W-02 | `e1d2ec64-ab76-4355-936e-ce17c08ae511` | 25, 21, 1 | PASS | PASS |
| AB-CIS-01 | `561dc5ba-33ae-4182-9b9f-4bc07946b7bd` | 3, 4 | PASS | PASS |
| HDFC-W-01 | `baebe9d1-d9de-4fc1-b423-0ef6eeda011b` | 59, 51, 50 | PASS | FAIL — p. 27 not in top 3 |
| HDFC-W-02 | `baebe9d1-d9de-4fc1-b423-0ef6eeda011b` | 47, 59, 46 | PASS | PASS |
| HDFC-CIS-01 | `093f7771-303d-4aaa-8c43-133a5d4363cc` | 11, 12 | PASS | PASS |
| ICICI-W-01 | `83e8c9ea-103e-4751-b12a-0fa969ff68e3` | 43, 42, 32 | PASS | PASS |
| ICICI-W-02 | `83e8c9ea-103e-4751-b12a-0fa969ff68e3` | 44, 60, 43 | PASS | PASS |
| ICICI-W-03 | `83e8c9ea-103e-4751-b12a-0fa969ff68e3` | 60, 59, 58 | PASS | PASS |
| SBI-W-01 | `58b40356-c0bd-40ce-9915-c988775a9db7` | 25 | PASS | PASS |
| SBI-W-02 | `58b40356-c0bd-40ce-9915-c988775a9db7` | 25, 5, 17 | PASS | PASS |
| SBI-CIS-01 | `53ea3e5c-c0bd-40ce-9915-c988775a9db7` | 1, 6, 4 | PASS | N/A — intentionally unsupported |

Summary: resolver/source identity correctness **12/12**; expected-page retrieval **10/12**;
page metadata was present on all returned hits.

## Full answer-pipeline result

The existing graph was started with the product-document selector for the evaluation
questions. The first case successfully resolved, retrieved evidence, and produced a
research draft. The run then stalled before `auditDraft` completed, so no final answer
was available for reliable scoring. The same audit-stage blocker prevented completing
the remaining 11 full answer runs within this evaluation.

Therefore:

- Answer correctness: **not scored**; no final answer results were completed.
- Citation correctness: **retrieval citations were source/page-valid for 12/12 runs**;
  exact expected-page retrieval was 10/12.
- Unsupported claims: **not scored**; no completed final answers were available to
  inspect. The SBI CIS question is explicitly labelled unsupported and must not be
  answered with customer-specific values.

## Findings and blocker

The resolver correctly selected the intended document IDs and did not cross-contaminate
wording/CIS sources. The two retrieval misses indicate ranking/recall gaps for the
Aditya Birla planned pre-authorisation fact and HDFC maternity waiting-period fact; the
expected facts are present in the stored chunks at the recorded pages.

The remaining blocker is the full answer pipeline's audit-model stage. A complete answer
accuracy and unsupported-claim evaluation requires a successful `auditDraft` execution;
no answer quality is claimed until that stage completes.
