import test from 'node:test';
import assert from 'node:assert/strict';
import { retrieveComparisonAcrossProducts } from '../src/graph/nodes/retrieve.ts';
import type { ProductDocument } from '../src/retrieval/product-document.ts';
import type { SearchHit } from '../src/retrieval/search.ts';
import { buildAuditPrompt } from '../src/graph/nodes/audit-draft.ts';
import { formatSourceCitation } from '../src/graph/nodes/render.ts';
import { unavailablePart } from '../src/graph/nodes/synthesize.ts';
import { verbatimFigures } from '../src/graph/nodes/research.ts';

function doc(id: string, filename: string, type: ProductDocument['documentType'], relatedWordId: string | null = null): ProductDocument {
  return { id, title: filename, documentType: type, sourceFilename: filename, insurer: filename, product: filename,
    productVariant: null, uin: null, pageCount: 10, relatedWordingDocumentId: relatedWordId,
    relatedWordingDocumentType: relatedWordId ? 'POLICY_WORDING' : null };
}

function hit(id: string, filename: string): SearchHit {
  return { id, section: 'Benefits', content: `${filename} evidence`, score: 1, sourceFilename: filename, documentType: 'POLICY_WORDING', page: 4 };
}

test('comparison retrieval gives every wording an independent evidence quota', async () => {
  const documents = [doc('ab', 'Aditya Birla.pdf', 'POLICY_WORDING'), doc('hdfc', 'HDFC.pdf', 'POLICY_WORDING'), doc('icici', 'ICICI.pdf', 'POLICY_WORDING'), doc('sbi', 'SBI.pdf', 'POLICY_WORDING')];
  const results = await retrieveComparisonAcrossProducts(documents, ['coverage'], async (id) => [hit(`${id}-chunk`, documents.find((d) => d.id === id)!.sourceFilename)]);
  assert.deepEqual(results[0].hits.map((item) => item.sourceFilename), ['Aditya Birla.pdf', 'HDFC.pdf', 'ICICI.pdf', 'SBI.pdf']);
});

test('comparison retrieval adds only verified CIS supplements', async () => {
  const documents = [doc('hdfc', 'HDFC.pdf', 'POLICY_WORDING'), doc('hcis', 'hdfc CIS.pdf', 'CUSTOMER_INFORMATION_SHEET', 'hdfc'), doc('ab', 'Aditya Birla.pdf', 'POLICY_WORDING'), doc('acis', 'Adityabirla CIS.pdf', 'CUSTOMER_INFORMATION_SHEET')];
  const calls: string[] = [];
  await retrieveComparisonAcrossProducts(documents, ['limits'], async (id) => { calls.push(id); return []; });
  assert.ok(calls.includes('hcis'));
  assert.ok(!calls.includes('acis'));
});

test('comparison audit prompt preserves user amounts and marks unavailable premiums', () => {
  const prompt = buildAuditPrompt({
    question: 'I earn 5 lakh annually and want 10 lakh coverage. Which plans should I consider?',
    draft: { claims: [{ text: 'Coverage differs by policy.', chunkIds: ['c1'], quote: 'Coverage differs by policy.' }], unanswered: ['premiums are not available'] },
    evidence: [{ id: 'c1', section: 'Benefits', content: 'Coverage differs by policy.', score: 1, sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING', page: 4 }],
  } as never);
  assert.match(prompt, /5 lakh/);
  assert.match(prompt, /10 lakh/);
  assert.doesNotMatch(prompt, /recommend a premium|premium is \d/);
  assert.equal(unavailablePart({ draft: { claims: [], unanswered: ['premium information'] }, queries: [], queryEvidence: [] } as never), 'The policy does not specify: premium information');
  assert.deepEqual(verbatimFigures('I earn 5 lakh annually and want 10 lakh coverage.'), ['5 lakh', '10 lakh']);
});

test('comparison citation provenance retains exact filename and page', () => {
  assert.match(formatSourceCitation(hit('c', 'ICICI.pdf')), /^ICICI\.pdf .*PDF page 4/);
});
