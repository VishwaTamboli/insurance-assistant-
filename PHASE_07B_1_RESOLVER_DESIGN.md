# Phase 07B-1 — Production PDF Document Resolver Design

## Scope and conclusion

This is a read-only design audit. No code, database, ingestion, migration, or source
document was changed.

The smallest safe change is to add a product-document resolution path alongside the
existing legacy policy-in-force path. The legacy path must remain unchanged. Real PDF
documents must be selected explicitly by their stored product metadata (or by an
explicit source filename), and an ambiguous or missing match must stop resolution rather
than selecting an arbitrary document.

The real PDFs do not have enough information to be represented as legacy policies:
`plan_code`, `jurisdiction`, `version`, and effective dates are intentionally null. The
resolver must therefore return a separate source-document shape and must never fabricate
those fields.

## Current request-to-retrieval flow

```text
POST /api/ask or /api/ask/stream
  -> read JSON body
  -> parseAskBody()
  -> graphInputOf()
  -> LangGraph app
       classify
       -> expand
       -> retrieve
            -> findPolicyInForce(planCode, jurisdiction, treatmentDate)
            -> hybridSearch(document.id, query, 3) for each expanded query
       -> research
       -> auditDraft -> synthesize / humanReview
  -> mapStateToResponse()
```

`src/api/server.ts` routes both endpoints through `parseAskBody`. In
`src/api/handlers/ask.ts`, `parseAskBody` currently requires uppercase `planCode` and
`jurisdiction`; `graphInputOf` forwards those values, the question, optional treatment
date, and history into the graph. The streaming handler uses the same graph input and
response mapper, so the resolver must be shared by both routes.

`classify` uses `state.planCode` when building understanding. `expand` only generates
search strings from the question understanding; it does not resolve a document.

`src/graph/nodes/retrieve.ts` is the resolution boundary. It currently:

1. Reads `planCode`, `jurisdiction`, and `treatmentDate` from graph state.
2. Calls `findPolicyInForce` for the member plan.
3. Optionally calls the same legacy resolver for a named comparison plan, or
   `findPoliciesInForce` for an all-policy comparison.
4. Uses each returned document's `id` to call `hybridSearch`.
5. Stores the legacy result in `selectedPolicy` and returns its evidence.

`findPolicyInForce` in `src/retrieval/policy-in-force.ts` filters on legacy columns and
the effective-date interval. It treats multiple active rows as an error, which is the
correct behavior for legacy policies but cannot resolve the seven PDF rows.

The current `AnswerRequest` has no insurer, product, UIN, document type, variant, or
source filename selector. `AnswerResponse.policy` also assumes every selected document
has non-null legacy identity and effective-date fields. These are the two API/state
boundaries that must be extended for production PDF selection.

## Available production metadata

The source registry in `src/ingestion/policy-file.ts` and the database metadata used by
`src/retrieval/search.ts` provide these selectors:

| Source | Type | Insurer | Product | UIN | Variant | Relationship |
|---|---|---|---|---|---|---|
| `Aditya Birla.pdf` | `POLICY_WORDING` | Aditya Birla Health Insurance Co. Limited | Activ One | `ADIHLIP27048V022627` | null | standalone |
| `Adityabirla CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | Aditya Birla Health Insurance Co. Limited | Activ One | `ADIHLIP27048V022627` | `VYTL` | unlinked; not verified |
| `HDFC.pdf` | `POLICY_WORDING` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | `HDFHLGP24095V032425` | null | standalone wording |
| `hdfc CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | HDFC ERGO General Insurance Company Limited | HDFC ERGO Group Health Insurance | `HDFHLGP24095V032425` | null | verified to `HDFC.pdf` |
| `ICICI.pdf` | `POLICY_WORDING` | ICICI Lombard General Insurance Company Limited | Complete Health Insurance | `ICIHLIP25035V082425` | null | standalone |
| `SBI.pdf` | `POLICY_WORDING` | SBI General Insurance Company Limited | SBI General Health Alpha | `SBIHLIP26038V012526` | null | standalone wording |
| `SBI CIS.pdf` | `CUSTOMER_INFORMATION_SHEET` | SBI General Insurance Company Limited | SBI General Health Alpha | `SBIHLIP26038V012526` | null | verified to `SBI.pdf` |

The registry's active discovery API returns only the seven allowlisted PDFs. The retired
fictional Markdown names are not active discovery results, and the legacy Markdown file
listing returns an empty list. The resolver should query production `policy_documents`
metadata, not discover Markdown files or infer a document from a lesson fixture.

## Proposed resolver contract

Add an optional explicit selector to the request and graph input. A suitable shape is:

```ts
interface ProductDocumentSelector {
  sourceFilename?: string;
  insurer?: string;
  product?: string;
  uin?: string;
  documentType?: 'POLICY_WORDING' | 'CUSTOMER_INFORMATION_SHEET' | 'POLICY_SCHEDULE';
  productVariant?: string | null;
}
```

The selector should be optional so existing callers using `planCode`, `jurisdiction`,
and `treatmentDate` remain valid. `sourceFilename` is the strongest explicit selector;
when it is supplied, every other supplied field must agree with the database row. It
must not be treated as permission to access an arbitrary path: the database record must
still be an active production document and its filename must be one of the seven
approved sources.

The resolver should return a discriminated result rather than pretending a PDF is a
legacy policy:

```ts
type ResolvedDocument =
  | { kind: 'legacy'; policy: PolicyDocument }
  | { kind: 'product'; document: ProductDocument }
  | { kind: 'not-found'; reason: string }
  | { kind: 'ambiguous'; candidates: ProductDocument[] };
```

`ProductDocument` should contain the database id, title, document type, source filename,
insurer, product, product variant, UIN, page count, and relationship metadata. Legacy
fields may be exposed as nullable database values for diagnostics, but must not be
filled with defaults.

Resolution rules:

1. If a product selector is present, use the product resolver and do not call the
   effective-date resolver for that selection.
2. Match supplied metadata with parameterized SQL. Use exact stored identity values
   after trimming input; do not use fuzzy product matching or infer a UIN.
3. Default `documentType` to `POLICY_WORDING` only when the caller has not explicitly
   requested a CIS or schedule. This keeps ordinary product questions on wording.
4. A requested `CUSTOMER_INFORMATION_SHEET` must resolve to a CIS row. A CIS is never
   treated as a customer-specific `POLICY_SCHEDULE`.
5. A supplied variant must match exactly. An omitted variant means “not specified,” not
   a wildcard if more than one candidate remains. A null variant can be requested
   explicitly when the caller needs the unvaried wording.
6. If no UIN is supplied, insurer + product + document type + variant must still produce
   exactly one row. Zero rows are not found; more than one row is ambiguous. The resolver
   must not choose by title, date, insertion order, or filename ordering.
7. If multiple products share an insurer or UIN, product and document type remain
   required disambiguators. If they still leave multiple rows, return ambiguity.
8. If both legacy identity and product identity are supplied, resolve both and reject a
   conflict. Do not silently let one selector override the other.
9. Missing selector information must produce a structured “document selection required”
   result (or human-review path), not a guessed Indian product.

The SQL should select the metadata columns already present in `policy_documents` and
should not require `effective_from` or `effective_to` for product documents. A product
resolver index already exists for `(insurer, product, product_variant, uin,
document_type)`; the implementation should use it without changing the schema.

## CIS and wording behavior

The composite foreign key and relationship trigger make the stored relationship
authoritative: a related row must be a `POLICY_WORDING` document. Retrieval should still
keep document selection explicit:

- Default product retrieval selects a `POLICY_WORDING` document.
- A CIS can be selected only with `documentType: CUSTOMER_INFORMATION_SHEET` or by a
  future explicit “include related CIS” option.
- A verified relationship may allow a wording-first retrieval mode to include its CIS
  as a separately labelled supplementary source. This must use the stored foreign-key
  relationship, not matching UIN alone.
- `hdfc CIS.pdf` may be related to `HDFC.pdf`; `SBI CIS.pdf` may be related to `SBI.pdf`.
- `Adityabirla CIS.pdf` has `VYTL` and remains unlinked because compatibility is not
  verified. Matching insurer, product, and UIN is insufficient to auto-link it.
- No CIS should be converted into a policy wording or schedule, and no relationship
  should be invented when the relation is null.

For the first implementation, the safest scope is one resolved document per ordinary
request. Relationship-aware supplementary retrieval can be a separate, explicit option;
it should not be implicit in the basic resolver.

## Compatibility with the legacy workflow

Keep `findPolicyInForce` and `findPoliciesInForce` unchanged. When no product selector is
present, `retrieve` follows the current legacy path, including treatment-date filtering,
comparison behavior, and `selectedPolicy` output. Existing fictional lesson workflows
are therefore not silently reinterpreted as real PDFs.

When a product selector is present, use a separate `selectedDocument` state channel and
leave `selectedPolicy` null. Search can reuse the existing `retrieveQueries` helper
because it only needs `{ id, title }`; `hybridSearch` already joins the document row and
returns source filename, document type, insurer, product, variant, UIN, and page/pageEnd
metadata. The graph's research and synthesis nodes can continue consuming `evidence`.

The API mapper should add a nullable product-document representation rather than placing
null legacy values into `policy`. The streaming handler must include the new state field
in its partial-state merge and emit a product-document selection event, while preserving
the current legacy `policy` event.

Comparison questions need an explicit policy. The smallest safe implementation supports
one explicitly selected product document first. It should reject or route mixed product
and legacy comparisons to human review until both sides have explicit selectors. It must
not call `findPoliciesInForce` and accidentally compare rows with null legacy fields.

## Recommended implementation slices

1. Add selector DTO validation and graph-input propagation without changing the existing
   required legacy fields for backward compatibility.
2. Add a read-only product resolver module returning the discriminated result above, with
   exact parameterized metadata matching and ambiguity errors.
3. Add `selectedDocument` state and branch in `retrieve`; leave the legacy branch and
   comparison resolver intact.
4. Extend the response and SSE mapping with nullable product-document metadata and keep
   legacy `policy` semantics unchanged.
5. Add an explicit source allowlist check for the seven approved filenames. This is a
   defense-in-depth check; the database query remains the source of truth for IDs and
   relationships.
6. Keep citations sourced from `SearchHit` page/pageEnd and source metadata. Do not
   synthesize page numbers or legacy section identities.

## Required tests

Unit and resolver tests should cover:

- `parseAskBody` accepts a valid product selector and rejects malformed selector fields.
- A legacy request still calls `findPolicyInForce` and produces the existing policy shape.
- Exact insurer/product/UIN/type resolution returns each approved wording document.
- Document type separates a wording row from its CIS row.
- Exact source filename resolution verifies all additional metadata and rejects conflicts.
- Missing UIN resolves only when the remaining identity is unique; otherwise it returns
  ambiguity, and it never invents a UIN.
- Multiple products, variants, or documents return ambiguity rather than first-row
  selection.
- Null, `VYTL`, and explicit variants have the intended exact-match behavior.
- Aditya Birla CIS cannot be auto-related; HDFC and SBI verified relationships are the
  only relationship expansions accepted.
- A product result leaves plan code, jurisdiction, version, and effective dates null;
  no legacy values are fabricated.
- Product retrieval passes the resolved document id to hybrid search and preserves page,
  pageEnd, source filename, type, insurer, product, variant, and UIN in evidence.
- A no-match or ambiguous result produces no evidence and a safe human-review/request-
  clarification outcome.
- Legacy and product selectors that conflict are rejected.
- The seven-source allowlist excludes all Markdown fixtures and any unexpected PDF.
- The SSE path and non-streaming path expose the same resolved document semantics.

The current `test/retrieve.test.ts` covers query concurrency and evidence merging but
does not cover document resolution. The current retrieval evaluation uses fictional
GOLD/SILVER/PLATINUM identities and cannot validate the real corpus. A new resolver test
module and real seven-document retrieval fixtures are required; no tests were run for
this read-only design task.

## Recommendation

**Proceed to Phase 07B implementation with an explicit product-document selector and a
separate resolved-document state/API shape.** Do not map real PDFs into the legacy
plan/date resolver, do not default to a filename based on question text, and do not
auto-link the Aditya Birla CIS. The principal remaining product decision before coding
is the client-facing selector shape; the safest initial contract is an explicit
`document` object with optional `sourceFilename` and metadata fields, requiring a unique
match and returning a clear ambiguity result otherwise.
