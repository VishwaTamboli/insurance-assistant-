-- Product-document ingestion constraints. Apply only after reviewing 001_policy_tables.sql.
-- This migration is intentionally not executed by Phase 05.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_documents_document_type_check') THEN
    ALTER TABLE policy_documents ADD CONSTRAINT policy_documents_document_type_check
      CHECK (document_type IN ('POLICY_WORDING', 'CUSTOMER_INFORMATION_SHEET', 'POLICY_SCHEDULE'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_documents_cis_relationship_check') THEN
    ALTER TABLE policy_documents ADD CONSTRAINT policy_documents_cis_relationship_check
      CHECK (document_type <> 'CUSTOMER_INFORMATION_SHEET' OR related_wording_document_id IS NULL OR related_wording_document_id <> id);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS policy_documents_related_wording_idx
  ON policy_documents (related_wording_document_id)
  WHERE related_wording_document_id IS NOT NULL;
