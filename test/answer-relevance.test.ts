import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackClaims } from '../src/graph/nodes/research.ts';
import { synthesize } from '../src/graph/nodes/synthesize.ts';

test('research fallback keeps only chunks directly matching the maternity subject', () => {
  const claims = fallbackClaims({
    intent: { subject: 'maternity hdfc ergo wording specify', topic: 'waiting-period' },
    evidence: [
      { id: 'generic', section: '', content: 'HDFC ERGO General Insurance Company Limited Policy Wording', score: 1 },
      { id: 'maternity', section: '14. Maternity Cover', content: 'An additional waiting period of 48 months applies.', score: 1 },
    ],
    queryEvidence: [
      { query: 'maternity', hits: [{ id: 'generic', section: '', content: 'HDFC ERGO General Insurance Company Limited Policy Wording', score: 0.9 }, { id: 'maternity', section: '14. Maternity Cover', content: 'An additional waiting period of 48 months applies.', score: 0.8 }] },
    ],
  } as never);
  assert.deepEqual(claims.map((claim) => claim.chunkIds), [['maternity']]);
});

test('generic CIS customer-specific requests receive an unavailable-details answer', async () => {
  const result = await synthesize({
    question: 'What is my individual premium and sum insured under the SBI General Health Alpha CIS?',
    selectedDocument: { documentType: 'CUSTOMER_INFORMATION_SHEET' },
    audit: { verdict: 'pass', issues: [], confidence: 0.95 },
    draft: { claims: [{ text: '10%/20%/30%', chunkIds: ['chunk-1'], quote: '10%/20%/30%' }], unanswered: [] },
    evidence: [{ id: 'chunk-1', section: 'Voluntary Co-Payment', content: '10%/20%/30%', score: 1 }],
    intent: { subject: 'individual premium sum insured under', topic: 'coverage', aspects: ['coverage'], outOfScope: false, format: { kind: 'direct' }, country: null, secondaryPlanCode: null, followUp: false },
  } as never);
  assert.match(result.final?.answer ?? '', /generic Customer Information Sheet does not contain/);
  assert.match(result.final?.answer ?? '', /policy schedule or certificate/);
  assert.deepEqual(result.final?.citations, []);
});

test('HDFC maternity waiting answer states 48 months and preserves its direct citation', async () => {
  const result = await synthesize({
    question: 'What maternity waiting period does the HDFC ERGO wording specify?',
    audit: { verdict: 'pass', issues: [], confidence: 0.95 },
    draft: { claims: [], unanswered: [] },
    evidence: [{
      id: 'hdfc-maternity', documentType: 'POLICY_WORDING', sourceFilename: 'HDFC.pdf',
      insurer: 'HDFC ERGO General Insurance Company Limited', product: 'Optima Secure',
      page: 27, pageEnd: 27, section: '14. Maternity Cover',
      content: 'Maternity cover has an additional waiting period of 48 months unless the Policy Schedule or Certificate of Insurance specifies otherwise.', score: 1,
    }],
    intent: { subject: 'maternity hdfc ergo wording specify', topic: 'waiting-period', aspects: ['waiting-period'], outOfScope: false, format: { kind: 'direct' }, country: null, secondaryPlanCode: null, followUp: false },
  } as never);
  assert.match(result.final?.answer ?? '', /48 months/);
  assert.match(result.final?.answer ?? '', /Policy Schedule or Certificate of Insurance/);
  assert.deepEqual(result.final?.citations, ['14. Maternity Cover']);
});

test('fully supported synthesis does not add an unavailable-information note', async () => {
  const result = await synthesize({
    question: 'What is the waiting period?', audit: { verdict: 'pass', issues: [], confidence: 0.9 },
    draft: { claims: [{ text: 'The waiting period is 30 days.', chunkIds: ['c1'], quote: 'The waiting period is 30 days.' }], unanswered: [] },
    queries: ['waiting period'], queryEvidence: [], evidence: [{ id: 'c1', section: 'Waiting periods', content: 'The waiting period is 30 days.', score: 1 }],
    intent: { subject: 'waiting period', topic: 'waiting-period', aspects: ['waiting-period'], format: { kind: 'direct' } },
  } as never);
  assert.doesNotMatch(result.final?.answer ?? '', /does not specify|team will review/);
});

test('partially supported synthesis names the unavailable part without removing supported claims', async () => {
  const result = await synthesize({
    question: 'What is covered and what is the room-rent limit?', audit: { verdict: 'pass', issues: [], confidence: 0.9 },
    draft: { claims: [{ text: 'Hospitalisation is covered.', chunkIds: ['c1'], quote: 'Hospitalisation is covered.' }], unanswered: ['the room-rent limit'] },
    queries: ['covered room rent'], queryEvidence: [], evidence: [{ id: 'c1', section: 'Coverage', content: 'Hospitalisation is covered.', score: 1 }],
    intent: { subject: 'covered room rent limit', topic: 'coverage', aspects: ['coverage'], format: { kind: 'direct' } },
  } as never);
  assert.match(result.final?.answer ?? '', /Hospitalisation is covered/);
  assert.match(result.final?.answer ?? '', /does not specify: the room-rent limit/);
});

test('unsupported synthesis identifies the unanswered question and remains human review', async () => {
  const result = await synthesize({
    question: 'What is the policy loan interest rate?', audit: { verdict: 'reject', issues: [], confidence: 0 },
    draft: { claims: [], unanswered: ['What is the policy loan interest rate?'] }, evidence: [], queryEvidence: [],
  } as never);
  assert.equal(result.final?.answer, 'The retrieved policy evidence does not address this question: What is the policy loan interest rate?');
});

test('research fallback skips bare outline markers and truncated lines', () => {
  const claims = fallbackClaims({
    intent: { subject: 'cancer treatment', topic: 'comparison' },
    evidence: [
      {
        id: 'garbage-marker',
        section: '7. Cancer of Specified Severity:',
        content: '7. Cancer of Specified Severity:\n\na. III.\nbaldness with',
        score: 1,
      },
      {
        id: 'clean-cancer',
        section: '1. Cancer of specified severity',
        content: '1. Cancer of specified severity\n\nA malignant tumour characterized by the uncontrolled growth\nand spread of malignant cells is covered under this benefit.',
        score: 0.9,
      },
    ],
    queryEvidence: [
      {
        query: 'cancer treatment',
        hits: [
          { id: 'garbage-marker', section: '7. Cancer of Specified Severity:', content: 'a.', score: 1 },
          { id: 'clean-cancer', section: '1. Cancer of specified severity', content: 'A malignant tumour', score: 0.9 },
        ],
      },
    ],
  } as never);
  assert.deepEqual(claims.map((claim) => claim.chunkIds), [['clean-cancer']]);
  assert.match(claims[0].text, /uncontrolled growth and spread of malignant cells is covered under this benefit\.$/);
  assert.doesNotMatch(claims[0].text, /^(?:a\.|III\.)$/);
});

test('catalog synthesis renders a clean table of approved documents', async () => {
  const result = await synthesize({
    question: 'list the policies',
    intent: { topic: 'catalog', outOfScope: false, format: { kind: 'table' }, subject: 'available policies', aspects: ['coverage'], country: null, secondaryPlanCode: null, followUp: false },
    audit: { verdict: 'pass', issues: [], confidence: 0.95 },
    draft: { claims: [], unanswered: [] },
    evidence: [
      {
        id: 'catalog-1',
        section: 'HDFC ERGO',
        content: 'HDFC ERGO — Optima Secure',
        score: 1,
        sourceFilename: 'HDFC.pdf',
        documentType: 'POLICY_WORDING',
        insurer: 'HDFC ERGO General Insurance Company Limited',
        product: 'Optima Secure',
      },
      {
        id: 'catalog-2',
        section: 'SBI General',
        content: 'SBI General — Health Alpha',
        score: 1,
        sourceFilename: 'SBI CIS.pdf',
        documentType: 'CUSTOMER_INFORMATION_SHEET',
        insurer: 'SBI General Insurance Company Limited',
        product: 'Health Alpha',
      },
    ],
    queryEvidence: [],
  } as never);
  assert.match(result.final?.answer ?? '', /Insurer \| Plan \/ Document \| Type \| File/);
  assert.match(result.final?.answer ?? '', /HDFC ERGO \| Optima Secure \| Policy Wording \| HDFC\.pdf/);
  assert.match(result.final?.answer ?? '', /SBI General \| Health Alpha \| Customer Info Sheet \(CIS\) \| SBI CIS\.pdf/);
  assert.deepEqual(result.final?.citations, []);
});

test('suppresses unrequested premium/cost disclaimers on non-cost questions', async () => {
  const result = await synthesize({
    question: 'Within what period does the SBI General wording say the company will settle or reject a claim?',
    audit: { verdict: 'pass', issues: [], confidence: 0.95 },
    draft: {
      claims: [{ text: 'SBI General settles or rejects a claim within 15 days.', chunkIds: ['sbi-1'], quote: 'within 15 days' }],
      unanswered: ['Policy premiums and exact treatment costs.'],
    },
    queries: ['claim settlement'],
    queryEvidence: [],
    evidence: [{ id: 'sbi-1', section: 'Claims', content: 'within 15 days', score: 1 }],
    intent: { subject: 'claim settlement', topic: 'coverage', aspects: ['coverage'], format: { kind: 'direct' } },
  } as never);
  assert.match(result.final?.answer ?? '', /15 days/);
  assert.doesNotMatch(result.final?.answer ?? '', /does not specify|premium/i);
});

test('keeps unavailable premium/cost note when the customer explicitly asks about cost', async () => {
  const result = await synthesize({
    question: 'Which policy is best for cancer treatment with low cost?',
    audit: { verdict: 'pass', issues: [], confidence: 0.9 },
    draft: {
      claims: [{ text: 'HDFC ERGO covers cancer of specified severity.', chunkIds: ['hdfc-1'], quote: 'cancer of specified severity' }],
      unanswered: ['Policy premiums and exact treatment costs.'],
    },
    queries: ['cancer treatment'],
    queryEvidence: [],
    evidence: [{ id: 'hdfc-1', section: 'Cancer', content: 'cancer of specified severity', score: 1 }],
    intent: { subject: 'cancer treatment', topic: 'comparison', aspects: ['comparison'], format: { kind: 'direct' } },
  } as never);
  assert.match(result.final?.answer ?? '', /does not specify: Policy premiums and exact treatment costs\./);
});
