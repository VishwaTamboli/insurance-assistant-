import type { GraphState, GraphUpdate } from '../state.ts';
import type { Aspect } from '../understanding.ts';
import { log } from './log.ts';

// The query expander still rewrites the question in the policy's own words — but now from
// the question understanding instead of three fixed strings. Each detected aspect gets
// one retrieval anchor in the wording the policy sections actually use (Exclusions,
// Waiting periods, Pre-authorisation…), so exclusion questions are searched under
// Exclusions and waiting-period questions under Waiting periods instead of everything
// under emergency queries. Subject-leading queries keep "what about planned surgery?"
// follow-ups on their resolved subject.

// Polished anchors per aspect, phrased in policy vocabulary. One query per anchor, so a
// comparison question expands like a coverage question (anchors are also retrieval
// dimensions worth comparing).
const ANCHORS: Record<Aspect, string[]> = {
  coverage: ['hospital treatment cover', 'treatment abroad'],
  exclusion: ['Exclusions', 'we do not pay for'],
  benefit: ['hospital benefits', 'out-patient benefits consultations'],
  'waiting-period': ['waiting period'],
  'pre-authorisation': ['pre-authorisation', 'notify emergency admission'],
  cost: ['co-payment sub-limit deductible', 'excess claim', 'cost sharing deductible'],
  // Eligibility questions need the policy's actual enrolment vocabulary. The Gold FR
  // document expresses this through the Definitions section and the Certificate of
  // Insurance rather than a standalone "eligibility" heading.
  eligibility: [
    'eligibility',
    'eligible members',
    'member named on the Certificate of Insurance',
    'membership enrolment',
    'age residency enrolment requirements',
  ],
  limit: ['annual limit'],
  definition: ['Definitions'],
  scenario: ['emergency treatment', 'Exclusions', 'waiting period'],
  'summary-request': ['hospital treatment', 'treatment abroad', 'out-patient benefits', 'waiting period', 'Exclusions'],
  'source-specific': ['hospital treatment cover'],
  'missing-information': [],
  comparison: ['hospital treatment cover', 'waiting period', 'annual limit', 'Exclusions'],
};

const MAX_QUERIES = 6;

export function expand(state: GraphState): GraphUpdate {
  const intent = state.intent!;
  const queries = buildQueries(intent.subject, intent.aspects, intent.country, state.question);
  return log('expand', { queries }, `${queries.length} queries from ${intent.aspects.join(' + ')}`);
}

export function buildQueries(
  subject: string,
  aspects: Aspect[],
  country: string | null,
  question = '',
): string[] {
  const queries: string[] = [];
  if (subject) queries.push(subject); // the member's own words first, kept verbatim

  // Preserve high-value insurance phrases that the subject normalizer may remove. These
  // targeted phrases are deliberately narrow and are placed before generic anchors so the
  // existing six-query budget keeps the terms most likely to identify the exact clause.
  queries.push(...targetedQueries(question));

  for (const aspect of aspects) {
    for (const anchor of ANCHORS[aspect]) {
      // Heading-word anchors (Exclusions, Definitions) reach their section best on their
      // own; the rest soak up the subject so the section found is about the subject.
      queries.push(subject && aspect !== 'exclusion' && aspect !== 'definition' ? `${anchor} ${subject}` : anchor);
    }
  }
  // A question naming a country is asking a cross-border question, so the territorial-area
  // wording the policies use ("Treatment abroad", "territorial area") anchors it too.
  if (country) queries.push(`treatment abroad territorial area ${country}`);

  return [...new Set(queries)].slice(0, MAX_QUERIES);
}

function targetedQueries(question: string): string[] {
  const lower = question.toLowerCase();
  const queries: string[] = [];

  if (/(pre.?author|planned treatment|72\s*hours?)/.test(lower)) {
    queries.push('pre-authorisation planned treatment', '72 hours pre-authorisation');
  }
  if (/(claim\w*.*document|document\w*.*claim|reimbursement)/.test(lower)) {
    queries.push('claim documents reimbursement', 'reimbursement claim documents');
  }
  if (/maternity/.test(lower) && /waiting/.test(lower)) {
    queries.push('maternity waiting period', '48 months maternity waiting period');
  }
  if (/(pre.?existing disease|\bped\b)/.test(lower) && /(waiting|how long|exclude|24\s*months?)/.test(lower)) {
    queries.push('pre-existing disease PED waiting period', '24 months pre-existing disease');
  }
  if (/claim/.test(lower) && /(settle|reject|rejection|15\s*days?)/.test(lower)) {
    queries.push('claim settlement', 'claim rejection', '15 days claim settlement');
  }
  return queries;
}
