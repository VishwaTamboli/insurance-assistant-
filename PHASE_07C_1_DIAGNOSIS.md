# Phase 07C-1 — Retrieval and Groq Quota Diagnosis

Read-only diagnostics covered only the five failed questions from the Groq evaluation.
No code, database, PDF, ingestion data, question, or model configuration was changed.

## Retrieval findings

The existing expansion produced the queries below. `keywordSearch` returned **zero hits
for every expanded query in all five cases**. Hybrid therefore had no keyword contribution
and was effectively vector ranking plus RRF bookkeeping. Retrieval keeps only the top 3
hybrid hits per query.

| ID | Expected page | Vector rank | Hybrid rank | Final evidence pages | Where lost | Smallest improvement |
|---|---:|---|---|---|---|---|
| AB-W-01 | 21 | 20 / 27 / not found | 20 / 27 / not found | 1, 29, 48, 24, 38, 42 | Page 21 is below top 3 for every query; first query has no match | Add a targeted `pre-authorisation planned treatment` / `72 hours` query and retain its top 5–10 hits |
| AB-W-02 | 21 | 8 / 7 / 11 | 8 / 7 / 11 | 15, 39, 26, 1, 42, 14 | Page 21 ranks 7–11, then is removed by top-3 truncation | Add a `claim documents reimbursement` anchor or raise claim-document query K to 10 |
| HDFC-W-01 | 27 | 15 / 5 | 15 / 5 | 83, 10, 7, 59, 51, 50 | Page 27 ranks 5 for the useful query and is removed by top-3 truncation | Raise waiting-period query K from 3 to 5 (or add a maternity-specific anchor) |
| ICICI-W-01 | 42 | not found / not found / not found | not found / not found / not found | 1, 3, 27, 4, 13, 19 | Query expansion dropped the key “pre-existing disease” subject; no query reached page 42 | Preserve the disease phrase and add `pre-existing disease 24 months` as a waiting-period query |
| SBI-W-01 | 25 | 19 / not found / 26 | 19 / not found / 26 | 1, 4, 30, 5, 11, 27, 6 | Page 25 is below top 3 or absent; query lacks “claim settlement” vocabulary | Add a `claim settlement/rejection` anchor and `15 days claim settlement` query |

The exact hybrid ranks above were recomputed from the existing vector and keyword result
sets with the implementation's RRF constant (`k=60`). The final evidence pages are the
union of each query's top three, matching the retrieval node's behavior.

## Groq quota diagnosis

A minimal Groq probe returned HTTP 200 and these response headers:

```text
x-ratelimit-limit-requests: 1000
x-ratelimit-limit-tokens: 8000
x-ratelimit-remaining-requests: 996
x-ratelimit-remaining-tokens: 7922
x-ratelimit-reset-requests: 5m45.6s
x-ratelimit-reset-tokens: 585ms
```

The request used 77 prompt tokens, 1 completion token, 78 total tokens. The prior
evaluation's HTTP 429s occurred after several large audit prompts and were consistent
with the **tokens-per-minute (TPM) limit**, not requests-per-minute (RPM). No daily-token
limit was exposed by the live Groq headers. The audit error handler correctly converted
429 into human review.

## Recommendation

Prioritize query expansion and the top-3 cutoff: restore the key claim terms, make
claim/waiting-period/number queries explicit, and use a small K increase only for those
targeted queries. Separately, limit audit prompt size or pace audit calls to stay below
8,000 TPM; no retrieval or database change is required to address the quota issue.
