import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRetrievedCitations, formatSourceCitation } from '../src/graph/nodes/render.ts';
import type { SearchHit } from '../src/retrieval/search.ts';

function hit(overrides: Partial<SearchHit> = {}): SearchHit {
  return {
    id: 'chunk-1', section: '3. Benefits', content: 'evidence', score: 1,
    ...overrides,
  };
}

test('formats PDF citations from retrieved metadata with page ranges', () => {
  assert.equal(
    formatSourceCitation(hit({
      sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING',
      insurer: 'HDFC ERGO General Insurance Company Limited',
      product: 'HDFC ERGO Group Health Insurance', page: 12, pageEnd: 14,
    })),
    'HDFC.pdf — POLICY_WORDING — HDFC ERGO General Insurance Company Limited — HDFC ERGO Group Health Insurance — PDF pages 12–14 — 3. Benefits',
  );
});

test('emits citations only when their section exists in retrieved evidence', () => {
  const evidence = [hit({ sourceFilename: 'ICICI.pdf', documentType: 'POLICY_WORDING', insurer: 'ICICI Lombard General Insurance Company Limited', product: 'Complete Health Insurance', page: 1 })];
  const citations = formatRetrievedCitations({
    final: { citations: ['3. Benefits', 'not retrieved'] }, evidence,
    draft: { claims: [{ text: 'evidence', chunkIds: ['chunk-1'], quote: 'evidence' }] },
  });
  assert.deepEqual(citations, ['ICICI.pdf — POLICY_WORDING — ICICI Lombard General Insurance Company Limited — Complete Health Insurance — PDF page 1 — 3. Benefits']);
});

for (const [name, filename, page, quote] of [
  ['AB-W-01', 'Aditya Birla.pdf', 21, '72 hours prior to the proposed treatment'],
  ['SBI-W-01', 'SBI.pdf', 25, 'settle or reject a Claim within 15 days'],
] as const) {
  test(`${name} maps a generic section to the claim-supported page`, () => {
    const evidence = [
      hit({ id: `${name}-wrong`, section: '', content: 'generic policy wording', sourceFilename: filename, documentType: 'POLICY_WORDING', insurer: 'Insurer', product: 'Product', page: 1 }),
      hit({ id: `${name}-right`, section: '', content: `The policy says ${quote}.`, sourceFilename: filename, documentType: 'POLICY_WORDING', insurer: 'Insurer', product: 'Product', page }),
    ];
    const citations = formatRetrievedCitations({
      final: { citations: [''] }, evidence,
      draft: { claims: [{ text: quote, chunkIds: [`${name}-right`], quote }] },
    });
    assert.equal(citations.length, 1);
    assert.match(citations[0], new RegExp(`PDF page ${page}( —|$)`));
  });
}

test('omits a citation when no retrieved hit supports the claim quote', () => {
  const citations = formatRetrievedCitations({
    final: { citations: ['3. Benefits'] }, evidence: [hit({ content: 'different text' })],
    draft: { claims: [{ text: 'missing', chunkIds: ['chunk-1'], quote: 'missing' }] },
  });
  assert.deepEqual(citations, []);
});

test('maps duplicate or empty section headings to each claim’s own insurer hit', () => {
  const evidence = [
    hit({ id: 'hdfc-c', section: '', content: 'HDFC covers cancer.', sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING', insurer: 'HDFC ERGO', product: 'Optima', page: 12 }),
    hit({ id: 'icici-c', section: '', content: 'ICICI covers cancer.', sourceFilename: 'ICICI.pdf', documentType: 'POLICY_WORDING', insurer: 'ICICI Lombard', product: 'Complete', page: 18 }),
  ];
  const citations = formatRetrievedCitations({
    final: { citations: ['', ''] },
    evidence,
    draft: {
      claims: [
        { text: 'HDFC covers cancer.', chunkIds: ['hdfc-c'], quote: 'HDFC covers cancer.' },
        { text: 'ICICI covers cancer.', chunkIds: ['icici-c'], quote: 'ICICI covers cancer.' },
      ],
    },
  });
  assert.equal(citations.length, 2);
  assert.match(citations[0], /^HDFC\.pdf .*PDF page 12$/);
  assert.match(citations[1], /^ICICI\.pdf .*PDF page 18$/);
});
