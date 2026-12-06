# Phase 07C-3 — Retrieval Evaluation After Query Expansion

Read-only evaluation of the same five failed questions from Phase 07C-1. No Groq audit,
full answer evaluation, database writes, ingestion, or source changes were performed.
The existing vector/keyword searches and RRF (`k=60`) were used; final evidence remains
the union of each query's top three hybrid results.

## Results

Ranks are within each 40-result search. `—` means the expected page was not returned.

### AB-W-01 — Aditya Birla planned pre-authorisation, expected page 21

Expanded queries:

```text
planned treatment under activ one
pre-authorisation planned treatment
72 hours pre-authorisation
pre-authorisation planned treatment under activ one
notify emergency admission planned treatment under activ one
```

| Query | Vector rank | Keyword results/pages | Keyword rank | Hybrid rank | Hybrid top 3 |
|---|---:|---|---:|---:|---|
| planned treatment under activ one | — | none | — | — | 1, 29, 48 |
| pre-authorisation planned treatment | 4 | 21, 24, 25, 24 | 1 | 2 | 24, 21, 25 |
| 72 hours pre-authorisation | 1 | 21 | 1 | 1 | 21, 24, 21 |
| pre-authorisation planned treatment under activ one | 20 | none | — | 20 | 1, 24, 38 |
| notify emergency admission planned treatment under activ one | 27 | none | — | 27 | 1, 38, 42 |

Final evidence pages: **1, 29, 48, 24, 21, 25, 38, 42**. Expected page: **PRESENT**.
Baseline: absent; targeted query now ranks page 21 at hybrid rank 1.

### AB-W-02 — Aditya Birla reimbursement documents, expected page 21

Expanded queries:

```text
documents activ one wording reimbursement
claim documents reimbursement
reimbursement claim documents
hospital treatment cover documents activ one wording reimbursement
treatment abroad documents activ one wording reimbursement
```

| Query | Vector rank | Keyword results/pages | Keyword rank | Hybrid rank | Hybrid top 3 |
|---|---:|---|---:|---:|---|
| documents activ one wording reimbursement | 8 | none | — | 8 | 15, 39, 26 |
| claim documents reimbursement | 1 | 21, 26, 26 | 1 | 1 | 21, 26, 26 |
| reimbursement claim documents | 1 | 21, 26, 26 | 1 | 1 | 21, 26, 26 |
| hospital treatment cover documents activ one wording reimbursement | 7 | none | — | 7 | 1, 42, 39 |
| treatment abroad documents activ one wording reimbursement | 11 | none | — | 11 | 1, 14, 39 |

Final evidence pages: **15, 39, 26, 1, 42, 14, 21**. Expected page: **PRESENT**.
Baseline: absent; targeted claim-document queries rank page 21 first.

### HDFC-W-01 — Maternity waiting period, expected page 27

Expanded queries:

```text
maternity hdfc ergo wording specify
maternity waiting period
48 months maternity waiting period
waiting period maternity hdfc ergo wording specify
```

| Query | Vector rank | Keyword results/pages | Keyword rank | Hybrid rank | Hybrid top 3 |
|---|---:|---|---:|---:|---|
| maternity hdfc ergo wording specify | 15 | none | — | 15 | 83, 10, 7 |
| maternity waiting period | 1 | 27 | 1 | 1 | 27, 62, 27 |
| 48 months maternity waiting period | 1 | 27 | 1 | 1 | 27, 62, 65 |
| waiting period maternity hdfc ergo wording specify | 5 | none | — | 5 | 59, 51, 50 |

Final evidence pages: **83, 10, 7, 27, 62, 65, 59, 51, 50**. Expected page:
**PRESENT**. Baseline: absent; page 27 moved from hybrid rank 5 to rank 1 for targeted queries.

### ICICI-W-01 — Pre-existing disease exclusion, expected page 42

Expanded queries:

```text
long icici complete health wording
pre-existing disease PED waiting period
24 months pre-existing disease
hospital treatment cover long icici complete health wording
treatment abroad long icici complete health wording
```

| Query | Vector rank | Keyword results/pages | Keyword rank | Hybrid rank | Hybrid top 3 |
|---|---:|---|---:|---:|---|
| long icici complete health wording | 16 | none | — | 16 | 1, 3, 27 |
| pre-existing disease PED waiting period | 1 | 11 | — | 2 | 11, 42, 44 |
| 24 months pre-existing disease | 1 | 43, 42, 11 | 2 | 1 | 42, 43, 43 |
| hospital treatment cover long icici complete health wording | 21 | none | — | 21 | 1, 4, 13 |
| treatment abroad long icici complete health wording | 8 | none | — | 8 | 1, 19, 3 |

Final evidence pages: **1, 3, 27, 11, 42, 44, 43, 4, 13, 19**. Expected page:
**PRESENT**. Baseline: absent; the 24-month targeted query ranks page 42 first.

### SBI-W-01 — Claim settlement/rejection period, expected page 25

Expanded queries:

```text
within sbi general wording say
claim settlement
claim rejection
15 days claim settlement
hospital treatment cover within sbi general wording say
treatment abroad within sbi general wording say
```

| Query | Vector rank | Keyword results/pages | Keyword rank | Hybrid rank | Hybrid top 3 |
|---|---:|---|---:|---:|---|
| within sbi general wording say | 19 | none | — | 19 | 1, 4, 30 |
| claim settlement | 1 | 25, 25, 7, 25 | 1 | 1 | 25, 25, 25 |
| claim rejection | 1 | 25, 25, 14, 25 | 1 | 1 | 25, 25, 14 |
| 15 days claim settlement | 1 | 25 | 1 | 1 | 25, 25, 27 |
| hospital treatment cover within sbi general wording say | — | none | — | — | 5, 11, 27 |
| treatment abroad within sbi general wording say | 26 | none | — | 26 | 6, 11, 1 |

Final evidence pages: **1, 4, 30, 25, 14, 27, 5, 11, 6**. Expected page:
**PRESENT**. Baseline: absent; all three claim-settlement queries rank page 25 first.

## Comparison summary

| Metric | Phase 07C-1 baseline | Phase 07C-3 |
|---|---:|---:|
| Expected pages present in final evidence | 0/5 | **5/5** |
| Cases with a keyword result containing expected page | 0/5 | **5/5** |
| Cases with a targeted hybrid rank ≤ 3 | 0/5 | **5/5** |

The smallest query-expansion change fully restored expected-page recall for these five
cases without changing retrieval, RRF, top-3 selection, embeddings, or database data.
