# Phase 02 cleanup and CIS audit

This repository now models product documents separately from customer policy schedules.
The preserved source set is:

- `Aditya Birla.pdf`, `HDFC.pdf`, `ICICI.pdf`, and `SBI.pdf` (policy wording)
- `Adityabirla CIS.pdf`, `hdfc CIS.pdf`, and `SBI CIS.pdf` (customer information sheets)

ICICI has no CIS and must not be represented as one. The six fictional Markdown policies
are retired examples and are excluded from typed PDF discovery; their live database rows
must be resolved by `(plan_code, jurisdiction, version)` and removed only in a separately
approved, backed-up transaction. This repository change does not perform live deletion,
ingestion, or database mutation.

## Document model

`POLICY_WORDING`, `CUSTOMER_INFORMATION_SHEET`, and `POLICY_SCHEDULE` are explicit document
types. Product documents carry insurer, product, variant, UIN, filename, SHA-256, page
count, extraction status, and (for CIS documents) a related wording document. Customer
policy schedules remain the only source for member-specific dates, limits, members, or
selected benefits.

PDF extraction is page-preserving and chunk metadata carries section and page provenance.
Search/API evidence exposes document type, filename, page, insurer, product, variant, and
UIN so CIS evidence cannot be mistaken for wording or a customer schedule.

## Operational cleanup sequence

Before any production cleanup, back up the database, inspect foreign keys/views/triggers/
policies, resolve the six live UUIDs, verify dependent rows, delete only those rows in a
transaction, and validate unrelated counts and orphan-free cascades before deleting source
files. Preserve all four wording PDFs byte-for-byte. Run a dry-run preview before ingestion.

Aditya Birla's `VYTL` variant remains unverified against the wording. CIS limits and
deadlines remain product-level claims until confirmed in wording and the selected schedule;
wording precedence and schedule-dependent options must be surfaced in answers.
