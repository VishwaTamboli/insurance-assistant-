import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkPdfPages } from '../src/ingestion/chunk.ts';
import { assertEmbeddingDimensions, documentIdentity, shouldSkipStoredDocument } from '../src/ingestion/ingest-utils.ts';
import { listActiveDocuments, type SourceDocument } from '../src/ingestion/policy-file.ts';
import { verifiedRelationships } from '../src/ingestion/relationships.ts';

test('active discovery returns seven real PDFs with correct document types', async () => {
  const documents = await listActiveDocuments();
  assert.deepEqual(documents.map((document) => document.sourceFilename), [
    'Aditya Birla.pdf', 'Adityabirla CIS.pdf', 'HDFC.pdf', 'ICICI.pdf', 'SBI CIS.pdf', 'SBI.pdf', 'hdfc CIS.pdf',
  ]);
  assert.equal(documents.filter((document) => document.documentType === 'POLICY_WORDING').length, 4);
  assert.equal(documents.filter((document) => document.documentType === 'CUSTOMER_INFORMATION_SHEET').length, 3);
  assert.equal(documents.filter((document) => document.documentType === 'POLICY_SCHEDULE').length, 0);
});

test('PDF chunks preserve page and section provenance', async () => {
  const chunks = await chunkPdfPages([
    { page: 4, text: '3. Waiting periods\nIllnesses have a waiting period.' },
    { page: 5, text: '4. Claims\nNotify the insurer within 24 hours.' },
  ]);
  assert.deepEqual(chunks.map((chunk) => chunk.metadata), [
    { section: '3. Waiting periods', page: 4, pageEnd: 4 },
    { section: '4. Claims', page: 5, pageEnd: 5 },
  ]);
});

test('only verified CIS relationships are created', async () => {
  const documents = await listActiveDocuments();
  assert.deepEqual(verifiedRelationships(documents), [
    { cisFilename: 'SBI CIS.pdf', wordingFilename: 'SBI.pdf' },
    { cisFilename: 'hdfc CIS.pdf', wordingFilename: 'HDFC.pdf' },
  ]);
  assert.equal(documents.find((document) => document.sourceFilename === 'Adityabirla CIS.pdf')?.relationshipVerified, false);
});

test('source identity and hash make retry idempotent', () => {
  const document = { documentType: 'POLICY_WORDING', sourceFilename: 'HDFC.pdf', contentHash: 'abc' } as SourceDocument;
  assert.equal(documentIdentity(document), 'POLICY_WORDING:HDFC.pdf');
  assert.equal(shouldSkipStoredDocument(document, { id: '1', documentType: 'POLICY_WORDING', sourceFilename: 'HDFC.pdf', contentHash: 'abc' }), true);
  assert.equal(shouldSkipStoredDocument(document, { id: '1', documentType: 'POLICY_WORDING', sourceFilename: 'HDFC.pdf', contentHash: 'changed' }), false);
  assert.equal(shouldSkipStoredDocument(document, { id: '1', documentType: 'CUSTOMER_INFORMATION_SHEET', sourceFilename: 'HDFC.pdf', contentHash: 'abc' }), false);
});

test('embedding dimensions are exactly 768', () => {
  assert.doesNotThrow(() => assertEmbeddingDimensions([Array.from({ length: 768 }, () => 0)]));
  assert.throws(() => assertEmbeddingDimensions([[1, 2, 3]]), /expected 768/);
});
