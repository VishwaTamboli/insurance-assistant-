import test from 'node:test';
import assert from 'node:assert/strict';
import { auditDraft, buildAuditPrompt } from '../src/graph/nodes/audit-draft.ts';

const state = {
  draft: { claims: [{ text: 'A supported claim.', chunkIds: ['chunk-1'], quote: 'A supported quote.' }], unanswered: [] },
  evidence: [{ id: 'chunk-1', section: 'Section 1', content: 'A supported quote.', score: 1 }],
  question: 'What is covered?',
  intent: { topic: 'coverage', subject: 'covered', aspects: ['coverage'], outOfScope: false, format: { kind: 'direct' }, country: null, secondaryPlanCode: null, followUp: false },
} as never;

test('rate-limited audit provider returns immediate human-review result', async () => {
  const error = Object.assign(new Error('quota exceeded'), { status: 429 });
  const result = await auditDraft(state, async () => { throw error; });
  assert.equal(result.audit?.verdict, 'reject');
  assert.equal(result.audit?.confidence, 0);
  assert.match(result.audit?.issues[0].problem ?? '', /Groq audit provider rate limit\/quota exceeded/);
});

test('audit prompt includes only cited evidence with source and page metadata', () => {
  const prompt = buildAuditPrompt({
    ...state,
    evidence: [
      { id: 'chunk-1', section: 'Test section', content: 'A supported quote.', score: 1,
        sourceFilename: 'HDFC.pdf', documentType: 'POLICY_WORDING', insurer: 'HDFC ERGO', product: 'Group Health', page: 12, pageEnd: 14 },
      { id: 'unrelated', section: 'Other section', content: 'Unrelated policy context.', score: 1, page: 99 },
    ],
  });
  assert.match(prompt, /HDFC\.pdf \| POLICY_WORDING \| HDFC ERGO \| Group Health \| pages 12-14/);
  assert.match(prompt, /A supported quote\./);
  assert.doesNotMatch(prompt, /Unrelated policy context/);
});
