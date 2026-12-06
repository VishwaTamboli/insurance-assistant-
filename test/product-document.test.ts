import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_PDF_SOURCES,
  resolveProductDocument,
  type ProductDocument,
} from '../src/retrieval/product-document.ts';

const wording: ProductDocument = {
  id: 'aditya-wording', title: 'Activ One', documentType: 'POLICY_WORDING',
  sourceFilename: 'Aditya Birla.pdf', insurer: 'Aditya Birla Health Insurance Co. Limited',
  product: 'Activ One', productVariant: null, uin: 'ADIHLIP27048V022627', pageCount: 1,
  relatedWordingDocumentId: null, relatedWordingDocumentType: null,
};

function queryReturning(rows: ProductDocument[], seen: { text?: string; values?: unknown[] } = {}) {
  return async <T>(text: string, values?: unknown[]) => {
    seen.text = text;
    seen.values = values;
    return { rows: rows as T[] };
  };
}

test('resolves an approved wording by exact metadata and defaults document type', async () => {
  const seen: { text?: string; values?: unknown[] } = {};
  const result = await resolveProductDocument({
    insurer: wording.insurer!, product: wording.product!, uin: wording.uin!,
  }, queryReturning([wording], seen));
  assert.deepEqual(result, { kind: 'resolved', document: wording });
  assert.equal(seen.values?.[1], 'POLICY_WORDING');
  assert.deepEqual(seen.values?.[0], APPROVED_PDF_SOURCES);
  assert.match(seen.text!, /d\.insurer = \$3/);
  assert.match(seen.text!, /d\.product = \$4/);
  assert.match(seen.text!, /d\.uin = \$5/);
});

test('requires an explicit CIS type and supports exact source filename selection', async () => {
  const cis = { ...wording, id: 'hdfc-cis', documentType: 'CUSTOMER_INFORMATION_SHEET' as const, sourceFilename: 'hdfc CIS.pdf' };
  const result = await resolveProductDocument({ sourceFilename: 'hdfc CIS.pdf', documentType: 'CUSTOMER_INFORMATION_SHEET' }, queryReturning([cis]));
  assert.equal(result.kind, 'resolved');
  if (result.kind === 'resolved') assert.equal(result.document.documentType, 'CUSTOMER_INFORMATION_SHEET');
});

test('rejects unapproved source filenames before database lookup', async () => {
  let called = false;
  const result = await resolveProductDocument({ sourceFilename: 'gold-fr-2026.md' }, async () => {
    called = true;
    return { rows: [] };
  });
  assert.equal(result.kind, 'not-found');
  assert.match(result.message, /not an approved PDF/);
  assert.equal(called, false);
});

test('returns clarification results instead of guessing on zero or multiple matches', async () => {
  const noMatch = await resolveProductDocument({ insurer: 'unknown' }, queryReturning([]));
  assert.equal(noMatch.kind, 'not-found');
  assert.match(noMatch.message, /No approved PDF/);

  const ambiguous = await resolveProductDocument({ product: 'Activ One' }, queryReturning([wording, { ...wording, id: 'other', sourceFilename: 'HDFC.pdf' }]));
  assert.equal(ambiguous.kind, 'ambiguous');
  assert.match(ambiguous.message, /ambiguous/);
});
