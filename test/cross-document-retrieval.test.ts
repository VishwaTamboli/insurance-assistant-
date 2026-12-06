import test from 'node:test';
import assert from 'node:assert/strict';
import { hybridSearchAcrossDocuments } from '../src/retrieval/search.ts';
import { listApprovedProductDocuments } from '../src/retrieval/product-document.ts';
import { formatSourceCitation } from '../src/graph/nodes/render.ts';

test('cross-document hybrid retrieval merges and ranks evidence across documents', async () => {
  const calls: string[] = [];
  const results = await hybridSearchAcrossDocuments(['wording-a', 'cis-b'], 'waiting period', 3,
    async (documentId) => {
      calls.push(documentId);
      return documentId === 'wording-a'
        ? [{ id: 'chunk-a', section: 'Waiting periods', content: 'A', score: 1 }]
        : [{ id: 'chunk-b', section: 'Waiting periods', content: 'B', score: 1 }, { id: 'chunk-a', section: 'Waiting periods', content: 'A', score: 1 }];
    });

  assert.deepEqual(calls, ['wording-a', 'cis-b']);
  assert.deepEqual(results.map((hit) => hit.id), ['chunk-a', 'chunk-b']);
  assert.ok(results[0].score > results[1].score);
});

test('approved document listing keeps the seven-source allowlist and metadata', async () => {
  let sql = '';
  let values: unknown[] = [];
  const documents = await listApprovedProductDocuments(async <T>(text: string, params?: unknown[]) => {
    sql = text;
    values = params ?? [];
    return { rows: [{ id: '1', sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING', title: 'HDFC', insurer: 'HDFC ERGO', product: 'Health', productVariant: null, uin: null, pageCount: 80, relatedWordingDocumentId: null, relatedWordingDocumentType: null }] as T[] };
  });

  assert.match(sql, /source_filename = ANY/);
  assert.equal((values[0] as string[]).length, 7);
  assert.equal(documents[0].sourceFilename, 'HDFC.pdf');
  assert.equal(documents[0].documentType, 'POLICY_WORDING');
});

test('cross-document citations preserve filename, type and PDF page provenance', () => {
  assert.equal(
    formatSourceCitation({
      id: 'chunk', section: 'Waiting periods', content: 'text', score: 1,
      sourceFilename: 'hdfc CIS.pdf', documentType: 'CUSTOMER_INFORMATION_SHEET', page: 11, pageEnd: 12,
      insurer: 'HDFC ERGO General Insurance Company Limited', product: 'Group Health Insurance',
    }),
    'hdfc CIS.pdf — CUSTOMER_INFORMATION_SHEET — HDFC ERGO General Insurance Company Limited — Group Health Insurance — PDF pages 11–12 — Waiting periods',
  );
});
