# Phase 07C-4 — Full Retrieval Regression Evaluation

Read-only retrieval evaluation of all 12 existing real-PDF questions after Phase 07C-2.
No Groq calls, answer generation, database writes, ingestion, or source changes were
performed. Ranks are the best rank for the expected page across the expanded queries;
`—` means the page was not returned by that search type.

| ID | Selected document / type | Expected page | Best vector rank | Best keyword rank | Best hybrid rank | In final evidence | Previous baseline | Regression |
|---|---|---:|---:|---:|---:|---|---|---|
| AB-W-01 | `Aditya Birla.pdf` / wording | 21 | 1 | 1 | 1 | **PASS** — 1, 29, 48, 24, 21, 25, 38, 42 | Absent | **Improved** |
| AB-W-02 | `Aditya Birla.pdf` / wording | 21 | 1 | 1 | 1 | **PASS** — 15, 39, 26, 21, 1, 42, 14 | Absent | **Improved** |
| AB-CIS-01 | `Adityabirla CIS.pdf` / CIS | 3 | 1 | — | 1 | **PASS** — 3, 7, 4 | Present | None |
| HDFC-W-01 | `HDFC.pdf` / wording | 27 | 1 | 1 | 1 | **PASS** — 83, 10, 7, 27, 62, 65, 59, 51, 50 | Absent | **Improved** |
| HDFC-W-02 | `HDFC.pdf` / wording | 46 | 2 | — | 2 | **PASS** — 47, 58, 43, 59, 46, 50, 53, 55, 36 | Present | None |
| HDFC-CIS-01 | `hdfc CIS.pdf` / CIS | 11 | 1 | — | 1 | **PASS** — 11, 12 | Present | None |
| ICICI-W-01 | `ICICI.pdf` / wording | 42 | 1 | 2 | 1 | **PASS** — 1, 3, 27, 11, 42, 44, 43, 4, 13, 19 | Absent | **Improved** |
| ICICI-W-02 | `ICICI.pdf` / wording | 44 | 1 | — | 1 | **PASS** — 59, 18, 29, 44, 43, 42 | Present | None |
| ICICI-W-03 | `ICICI.pdf` / wording | 60 | 1 | 1 | 1 | **PASS** — 60, 59, 6, 19, 42 | Present | None |
| SBI-W-01 | `SBI.pdf` / wording | 25 | 1 | 1 | 1 | **PASS** — 1, 4, 30, 25, 14, 27, 5, 11, 6 | Absent | **Improved** |
| SBI-W-02 | `SBI.pdf` / wording | 25 | 1 | — | 1 | **PASS** — 28, 25, 27, 19, 26, 5, 12 | Present | None |
| SBI-CIS-01 | `SBI CIS.pdf` / CIS | N/A — unsupported customer-specific fact | — | — | — | **N/A** — 5, 6, 8, 1, 3, 2 | N/A | None |

## Summary

- Correct document selected: **12/12**.
- Answerable expected pages present in final evidence: **11/11**.
- Unsupported SBI CIS question correctly has no expected page: **N/A**.
- Previously failed cases recovered: **5/5**.
- Retrieval regressions: **none**.

The updated query expansion improved the five diagnosed failures without changing vector
search, keyword search, RRF, the top-3 limit, embeddings, or the database corpus.
