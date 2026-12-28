import type { Claim } from '../state.ts';
import type { Format, FormatKind } from '../understanding.ts';
import type { SearchHit } from '../../retrieval/search.ts';
import { normalize } from './quote-check.ts';

// The deterministic answer renderers from the question-understanding phase (Phase 7),
// moved here unchanged. The synthesizer LLM now writes the answer itself (guide step 4);
// these renderers stay as its safety net: whenever the LLM's text fails the citation or
// format check, the SAME audited claims are rendered this way instead — so the response
// formats the member asked for keep working even on a bad model day.

export interface Tools {
  sectionOf: (chunkId: string) => string;
  policyOf: (chunkId: string) => string;
  isRealPdf?: (chunkId: string) => boolean;
  format: Format;
  used: Claim[];
  subject: string;
}

function escapeCell(value: string): string {
  return value.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim();
}

function claimTextWithPolicy(claim: Claim, used: Claim[], tools: Tools): string {
  const policies = new Set(used.map((c) => tools.policyOf(c.chunkIds[0])));
  if (policies.size <= 1 || !tools.isRealPdf?.(claim.chunkIds[0])) return claim.text;
  const label = tools.policyOf(claim.chunkIds[0]);
  const coreName = label.replace(/\s*\(CIS\)$/, '').trim();
  if (claim.text.toLowerCase().includes(coreName.toLowerCase())) return claim.text;
  return `**${label}:** ${claim.text}`;
}

// A claim's citation marker is its position in the printed answer, so the [n]s always
// line up with the citations array the API returns — even when a format prints a subset.
function marked(claims: Claim[], tools: Tools): string[] {
  return claims.map((claim, index) => `${claimTextWithPolicy(claim, claims, tools)} [${index + 1}]`);
}

const ANSWERS: Record<FormatKind, (used: Claim[], tools: Tools) => string> = {
  direct: (used, tools) => marked(used, tools).join('\n'),

  short: (used, tools) => marked(used, tools).join('\n'),

  bullets: (used, tools) => used.map((claim, index) => `- ${claimTextWithPolicy(claim, used, tools)} [${index + 1}]`).join('\n'),

  numbered: (used, tools) => used.map((claim, index) => `${index + 1}. ${claimTextWithPolicy(claim, used, tools)} [${index + 1}]`).join('\n'),

  summary: (used, tools) =>
    `${tools.format.strict ? '' : 'Key points:\n'}${used.map((claim, index) => `${index + 1}. ${claimTextWithPolicy(claim, used, tools)} [${index + 1}]`).join('\n')}`,

  steps: (used, tools) =>
    used.map((claim, index) => `Step ${index + 1}: ${claimTextWithPolicy(claim, used, tools)} [${index + 1}]`).join('\n'),

  detailed: (_used, { sectionOf, used: claims }) =>
    claims.map((claim, index) => {
      const detail = claim.quote.length > claim.text.length ? claim.quote : null;
      return `${claim.text} [${index + 1}]${detail ? `\n    from section ${sectionOf(claim.chunkIds[0])}: ${detail}` : ''}`;
    }).join('\n'),

  example: (used) =>
    used.length > 0 ? `For example, the policy wording says: ${used[0].text} [1]` : '',

  sources: (used, { sectionOf }) =>
    used.map((claim, index) => `${sectionOf(claim.chunkIds[0])} [${index + 1}]\n  "${claim.quote}"`).join('\n'),

  table: (used, { sectionOf, policyOf }) => {
    const policies = new Set(used.map((claim) => policyOf(claim.chunkIds[0])));
    const header = policies.size > 1 ? 'Policy | What the wording says' : 'Section | What your policy says';
    const cell = policies.size > 1
      ? (claim: Claim, index: number) => `${escapeCell(policyOf(claim.chunkIds[0]))} | ${escapeCell(claim.text)} [${index + 1}]`
      : (claim: Claim, index: number) => `${escapeCell(sectionOf(claim.chunkIds[0]))} | ${escapeCell(claim.text)} [${index + 1}]`;
    return [header, '--- | ---', ...used.map(cell)].join('\n');
  },
};

// The Phase-7 fallback: shape the given claims into the requested format deterministically.
export function renderFallback(used: Claim[], tools: Tools): string {
  return ANSWERS[tools.format.kind](used, tools);
}

// ---------- claim selection shared by the LLM prompt and the fallback ---------- //

// "Answer briefly" and "give me an example" print the claim that best matches the
// question's subject, not just the first one; "summarise in 3 points" caps the count.
export function pickClaims(claims: Claim[], format: Format, subject: string): Claim[] {
  if (format.kind === 'short' || format.kind === 'example') {
    return [bestMatching(claims, subject) ?? claims[0]];
  }
  if (format.kind === 'summary') {
    return claims.slice(0, format.points ?? 3);
  }
  return claims;
}

// True when the claim's evidence content contains any subject word ("dental").
export function relates(claim: Claim, subject: string, sectionsById: Map<string, SearchHit>): boolean {
  const chunk = sectionsById.get(claim.chunkIds[0]);
  if (!chunk) return false;
  const text = `${chunk.section}\n${chunk.content}`.toLowerCase();
  return subject.split(' ').some((word) => word.length > 2 && text.includes(word));
}

function bestMatching(claims: Claim[], subject: string): Claim | null {
  if (!subject) return null;
  const words = subject.split(' ');
  return [...claims]
    .sort((a, b) => score(b, words) - score(a, words))[0] ?? null;
}

function score(claim: Claim, words: string[]): number {
  const text = `${claim.text} ${claim.quote}`.toLowerCase();
  return words.reduce((total, word) => total + (text.includes(word) ? 1 : 0), 0);
}

// ---------- lookups shared by all answer paths ---------- //

// id → section, from the run's merged evidence.
export function sectionLookup(state: { evidence: SearchHit[] }): (chunkId: string) => string {
  const byId = new Map(state.evidence.map((hit) => [hit.id, hit.section]));
  return (chunkId) => byId.get(chunkId) ?? 'unknown section';
}

export function shortPolicyLabel(hit: SearchHit): string {
  const raw = hit.insurer?.trim() || hit.sourceFilename?.trim() || '';
  if (!raw) return '';
  let name = raw
    .replace(/\b(?:General|Health)\s+Insurance\s+Co(?:mpany|\.)?\s*(?:Limited|Ltd\.?)?/gi, '')
    .replace(/\b(?:Limited|Ltd\.?)$/gi, '')
    .replace(/\.pdf$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^aditya\s*birla$/i.test(name)) name = 'Aditya Birla Health';
  else if (/^hdfc\s*ergo$/i.test(name)) name = 'HDFC ERGO';
  else if (/^icici\s*lombard$/i.test(name)) name = 'ICICI Lombard';
  else if (/^sbi$/i.test(name)) name = 'SBI General';
  const isCis = hit.documentType === 'CUSTOMER_INFORMATION_SHEET';
  return isCis ? `${name} (CIS)` : name;
}

// id → the policy document the chunks were searched in. Real PDF hits carry insurer and
// sourceFilename directly, so check evidence first; fall back to queryEvidence titles
// for legacy plans (GOLD, PLATINUM).
export function policyLookup(state: { queryEvidence: { documentTitle?: string; hits: SearchHit[] }[] } & { evidence: SearchHit[] }): (chunkId: string) => string {
  const byId = new Map(state.evidence.map((hit) => [hit.id, hit]));
  return (chunkId) => {
    const hit = byId.get(chunkId);
    if (hit && (hit.insurer || hit.sourceFilename)) {
      const label = shortPolicyLabel(hit);
      if (label) return label;
    }
    return state.queryEvidence.find(({ hits }) => hits.some((h) => h.id === chunkId))?.documentTitle
      ?? 'your policy';
  };
}

/** A citation string built only from one retrieved hit's stored metadata. */
export function formatSourceCitation(hit: SearchHit): string {
  if (!hit.sourceFilename) return hit.section;

  const identity = [hit.sourceFilename, hit.documentType, hit.insurer, hit.product]
    .filter((value): value is string => Boolean(value));
  const page = hit.page === undefined
    ? null
    : hit.pageEnd !== undefined && hit.pageEnd !== hit.page
      ? `PDF pages ${hit.page}–${hit.pageEnd}`
      : `PDF page ${hit.page}`;
  return [...identity, page, hit.section].filter((value): value is string => Boolean(value)).join(' — ');
}

/** Map internal section citations back to the retrieved evidence that supplied them. */
export function formatRetrievedCitations(state: {
  final?: { citations: string[] };
  evidence: SearchHit[];
  draft?: { claims: Claim[] };
}): string[] {
  const claims = state.draft?.claims ?? [];
  const usedClaimIndices = new Set<number>();

  return (state.final?.citations ?? []).flatMap((citation) => {
    const candidates = state.evidence.filter((candidate) => candidate.section === citation);

    // Match each citation position to its own supporting claim so repeated/empty
    // section headings across insurers don't all collapse onto the first matching hit.
    for (let index = 0; index < claims.length; index += 1) {
      if (usedClaimIndices.has(index)) continue;
      const claim = claims[index];
      const hit = candidates.find((candidate) =>
        claim.chunkIds.includes(candidate.id)
        && claim.quote.length > 0
        && normalize(candidate.content).includes(normalize(claim.quote)));
      if (hit) {
        usedClaimIndices.add(index);
        return [formatSourceCitation(hit)];
      }
    }

    const fallbackHit = candidates.find((candidate) => claims.some((claim) =>
      claim.chunkIds.includes(candidate.id)
      && claim.quote.length > 0
      && normalize(candidate.content).includes(normalize(claim.quote))));
    return fallbackHit ? [formatSourceCitation(fallbackHit)] : [];
  });
}
