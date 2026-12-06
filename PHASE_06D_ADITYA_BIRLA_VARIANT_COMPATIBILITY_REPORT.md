# Phase 06D — Aditya Birla CIS Variant Compatibility Audit

Date: 2026-12-02  
Scope: read-only inspection of the two original PDFs and local relationship metadata. No database access, ingestion, or file/code/chunk changes.

## Recommendation

**NOT VERIFIED: keep `Adityabirla CIS.pdf` unlinked to `Aditya Birla.pdf`.**

The documents clearly belong to the same insurer/product family and share UIN `ADIHLIP27048V022627`. The CIS, however, is explicitly labelled `Activ One VYTL`, while the wording’s benefit-table annexure is explicitly labelled `Activ One NXT`. The wording does not contain `VYTL`, and the CIS does not establish that `VYTL` maps to the wording’s `Activ One NXT` annexure. No direct contradiction was proven, so this is not classified as INCOMPATIBLE; the exact variant relationship remains unverified.

## Source identity evidence

| Source | Pages | Identity observed |
|---|---:|---|
| `Aditya Birla.pdf` | 56 | `Activ One Policy Wording`; insurer `ADITYA BIRLA HEALTH INSURANCE CO. LIMITED`; product `Activ One`; UIN `ADIHLIP27048V022627`; annexures include a Product Benefit Table and Chronic Management Program. |
| `Adityabirla CIS.pdf` | 7 | `Activ One VYTL CUSTOMER INFORMATION SHEET / KNOW YOUR POLICY`; insurer `Aditya Birla Health Insurance Co. Limited`; product `Activ One`; UIN `ADIHLIP27048V022627`. |

Current SHA-256 values, matching the prior registry audit:

- `Aditya Birla.pdf`: `83bc85d8b8c0b0951da5207fcd12e5762905fc5cf1828f2ba63468c2ea9b38a0`
- `Adityabirla CIS.pdf`: `e42b2df15861efea9ef62a39d6f3504b4d69ed44986eee050813936229791a45`

## Meaning of `VYTL`

The available evidence supports treating `VYTL` as a plan/variant identifier used by the CIS, not as a confirmed wording-version identifier:

- It appears in the CIS title as `Activ One VYTL` and in its policy-clause mapping table.
- It does not appear anywhere in the wording extraction.
- The wording says that benefits and exclusions depend on the “specified variant” and the Policy Schedule, which shows that variant-specific configurations exist.
- The wording contains a separate `Activ One NXT` Product Benefit Table in Annexure III and additional `Activ One NXT` annexure material. That is evidence of a named product/benefit configuration, but not proof that it is the same as `VYTL`.
- Neither PDF defines the expansion or formal meaning of the four-letter code `VYTL`.

Therefore the audit cannot safely claim that `VYTL` is merely an alternate label for `NXT`, nor that it is a wording revision.

## Cross-document comparison

| Area | CIS evidence | Wording evidence | Result |
|---|---|---|---|
| Product identity | `Activ One VYTL`; UIN shown on pages 1–7 | `Activ One Policy Wording`; same UIN repeated through the document | Same product family; variant still unresolved |
| Basic benefits | Hospitalization, pre/post hospitalization, Claim Protect, domiciliary, home health, AYUSH, organ donor, annual check-up, Super Reload, Super Credit, chronic care and health-management benefits | Corresponding Section C benefits and Product Benefit Table, with applicability controlled by the Policy Schedule | Broad alignment; not proof of exact variant |
| Optional benefits | C.15.1–C.15.11, including waiting-period reductions, room-rent options, deductible, PPN discount, critical illness, personal accident and related covers | Product Benefit Table lists corresponding optional/in-built benefits and limits; wording says availability depends on the selected variant and Policy Schedule | Broad alignment; exact option set must be confirmed for VYTL |
| Exclusions | D.1.4–D.1.18 and D.2.1–D.2.8; standard and specific exclusions listed | Wording contains the same D.1/D.2 exclusion families and codes | No contradiction found in the reviewed summary |
| Waiting periods and limits | Initial 30 days, critical-illness 60 days, listed disease 24 months, PED 36 months; financial limits shown as Nil in the CIS | Wording contains the corresponding waiting-period clauses and Product Benefit Table values | Values are consistent at summary level; plan-specific applicability remains schedule-dependent |
| Definitions and conditions | CIS refers to the policy clauses and states the policy document prevails | Wording supplies the full definitions, claims, conditions, exclusions and annexures | CIS is a summary, not an independent replacement for wording |
| Relationship reference | CIS says to read the policy document and lists clause numbers | Wording does not identify `VYTL` or explicitly reference this CIS | Relationship is plausible but not verified |

The CIS’s own legal disclaimer states that it must be read with the policy document and that the policy document prevails in case of conflict. This confirms the expected precedence rule but does not resolve the missing VYTL-to-wording mapping.

## Contradictions and unresolved evidence

No direct contradiction was confirmed in the reviewed benefits, exclusions, waiting periods, limits, definitions, or conditions. The important unresolved evidence is documentary identity:

1. CIS variant: `VYTL`.
2. Wording benefit-table label: `Activ One NXT`.
3. Wording body: generic `Activ One` with selected benefits controlled by a Policy Schedule.
4. No issuer-provided cross-reference maps `VYTL` to `NXT` or identifies the exact wording revision applicable to the CIS.

Matching UIN alone is insufficient because the same product UIN can cover multiple plan configurations whose selected benefits and limits are controlled by the schedule or variant.

## Project metadata and validation logic

The local registry correctly records:

```text
Aditya Birla.pdf       POLICY_WORDING                 variant=null, UIN=ADIHLIP27048V022627
Adityabirla CIS.pdf    CUSTOMER_INFORMATION_SHEET     variant=VYTL,  UIN=ADIHLIP27048V022627
```

The CIS has `relationshipVerified: false` and no `relatedWordingFilename`. `verifiedRelationships()` therefore does not create a relationship for it. This is the correct current behavior.

The validator checks insurer, product, and UIN equality, and only rejects a variant mismatch when the wording also has a non-null variant. Because the wording variant is currently `null`, changing this CIS to verified would not independently prove that `VYTL` matches the wording. The validator is therefore not evidence of compatibility; issuer confirmation is still required before enabling the link.

## Required evidence before linking

Obtain one of the following from the issuer or an authoritative product schedule:

- a direct statement that `VYTL` uses this exact `Activ One` policy wording and `Activ One NXT` benefit table;
- a policy schedule or product matrix showing `VYTL` and the applicable wording/benefit-table revision; or
- a wording revision that explicitly identifies `VYTL`.

Until then, keep the CIS as a separate `CUSTOMER_INFORMATION_SHEET` document with no CIS-to-wording relationship. Do not classify it as a Policy Schedule and do not infer compatibility from the matching UIN.

No PDFs, metadata files, code, chunks, or PostgreSQL records were modified.
