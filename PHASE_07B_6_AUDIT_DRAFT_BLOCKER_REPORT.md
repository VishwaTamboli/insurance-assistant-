# Phase 07B-6 — Audit Blocker Diagnosis

1. `auditDraft` reaches `auditChatModel().withStructuredOutput(AuditSchema).invoke()` and never receives a parsed result.
2. Direct reproduction with `AB-W-01` stalls at `AUDIT_START`; no parser or application error is emitted before the 30-second signal.
3. Both configured model names exist: metadata requests returned HTTP 200 for `gemini-3.5-flash` and `gemini-3.5-flash-lite`.
4. A minimal structured-output request to `gemini-3.5-flash` returned HTTP 429 `RESOURCE_EXHAUSTED`.
5. The API reports the free-tier daily `generate_content` quota is exhausted, with retry availability in about 12 hours.
6. Therefore the root cause is provider quota exhaustion, not PDF content, retrieval, Zod parsing, or the generated schema.
7. LangGraph retries the model node, making the quota failure appear as a stall; `AbortSignal.timeout(30s)` does not produce a surfaced application result in this path.
8. Smallest operational fix: use a Google/API project with available `generateContent` quota or wait for quota reset, then rerun one question.
9. Smallest hardening fix: classify HTTP 429/resource-exhausted errors as non-retryable and route directly to human review with a clear provider-unavailable error.

No code, database, migration, ingestion, PDF, or policy data was modified.
