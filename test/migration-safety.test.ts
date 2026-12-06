import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('compatibility migration has race-resistant relationship enforcement', async () => {
  const sql = await readFile(new URL('../sql/003_real_document_schema_compatibility.sql', import.meta.url), 'utf8');
  assert.match(sql, /related_wording_document_type[\s\S]*GENERATED ALWAYS/);
  assert.match(sql, /policy_documents_related_wording_type_fkey[\s\S]*FOREIGN KEY \(related_wording_document_id, related_wording_document_type\)/);
  assert.match(sql, /OLD\.document_type = 'POLICY_WORDING'[\s\S]*CUSTOMER_INFORMATION_SHEET/);
  assert.doesNotMatch(sql, /pg_advisory_xact_lock|hashtextextended/);
  assert.match(sql, /discriminator_generated <> 's'/);
  assert.match(sql, /expected_discriminator_expression text/);
  assert.match(sql, /expected_discriminator_expression := regexp_replace/);
  assert.match(sql, /character varying\(32\).*POLICY_WORDING.*character varying\(32\)/s);
  assert.match(sql, /regexp_replace\(discriminator_expression[\s\S]*<> expected_discriminator_expression/);
  assert.match(sql, /Incompatible constraint public\.policy_documents_related_wording_type_fkey exists/);
  assert.match(sql, /Incompatible index public\.policy_documents_source_identity_idx exists/);
  assert.match(sql, /Incompatible trigger public\.policy_documents_relationship_type_trigger exists/);
  assert.match(sql, /duplicate \(%\) exists in public\.policy_documents/);
  assert.doesNotMatch(sql, /DROP\s+(INDEX|TABLE|COLUMN|CONSTRAINT)/i);
});

test('compatibility migration preserves chunk index definitions by omission', async () => {
  const sql = await readFile(new URL('../sql/003_real_document_schema_compatibility.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /policy_chunks_embedding_idx|policy_chunks_tsv_idx|DROP\s+INDEX/i);
});
