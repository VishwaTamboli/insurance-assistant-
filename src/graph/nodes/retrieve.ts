import { findPoliciesInForce, findPolicyInForce } from '../../retrieval/policy-in-force.ts';
import { listApprovedProductDocuments, resolveProductDocument, type ProductDocument } from '../../retrieval/product-document.ts';
import { expandSearchContext, hybridSearch, hybridSearchAcrossDocuments, type SearchHit } from '../../retrieval/search.ts';
import type { GraphState, GraphUpdate } from '../state.ts';
import { heading } from './log.ts';

// Chunks kept per query: 3, the K of the recall check.
const HITS_PER_QUERY = 3;
type SearchFunction = typeof hybridSearch;

// A real node, not a fake: it needs no LLM, only step 2's search. It finds the ONE policy
// in force for the member's plan and country on the treatment date, then runs the hybrid
// search once per query. Comparison questions that name another plan search that policy
// too — same jurisdiction, same effective-date rule, so no second-country or stale-version
// wording can sneak in. Repeats are fine: the evidence reducer drops them.
export async function retrieve(state: GraphState): Promise<GraphUpdate> {
  const { planCode, jurisdiction, treatmentDate } = state;
  if (state.document) {
    const resolution = await resolveProductDocument(state.document);
    if (resolution.kind !== 'resolved') {
      console.log(`→ retrieve  ${resolution.message}`);
      return { evidence: [], queryEvidence: [], selectedPolicy: null, selectedDocument: null, resolutionError: resolution.message };
    }
    const document = resolution.document;
    console.log(`→ retrieve  searches ${document.sourceFilename}`);
    const results = await retrieveQueries(document, state.queries, hybridSearch);
    const evidence = results.flatMap(({ hits }) => hits);
    results.forEach(({ query, hits, error }) => {
      if (error) console.error(`    ${`"${query}"`.padEnd(36)} search failed: ${error}`);
    });
    return { evidence, queryEvidence: results, selectedPolicy: null, selectedDocument: document, resolutionError: null };
  }
  if (!planCode && !jurisdiction) {
    const documents = await listApprovedProductDocuments();
    if (state.intent?.topic === 'catalog') {
      const catalogHits: SearchHit[] = documents.map((doc) => {
        const typeLabel = doc.documentType === 'CUSTOMER_INFORMATION_SHEET'
          ? 'Customer Information Sheet (CIS)'
          : doc.documentType === 'POLICY_WORDING'
            ? 'Policy Wording'
            : doc.documentType;
        const details = [
          doc.insurer ?? doc.title,
          doc.product,
          typeLabel,
          doc.sourceFilename,
          doc.pageCount ? `${doc.pageCount} pages` : null,
        ].filter((value): value is string => Boolean(value)).join(' — ');
        return {
          id: `catalog-${doc.id}`,
          section: doc.title,
          content: details,
          score: 1,
          documentType: doc.documentType,
          sourceFilename: doc.sourceFilename,
          insurer: doc.insurer ?? undefined,
          product: doc.product ?? undefined,
          productVariant: doc.productVariant ?? undefined,
          uin: doc.uin ?? undefined,
        };
      });
      return {
        evidence: catalogHits,
        queryEvidence: [{ query: state.question, hits: catalogHits, documentTitle: 'approved policy catalog' }],
        selectedPolicy: null,
        selectedDocument: null,
        resolutionError: null,
      };
    }

    const scopedDocuments = state.intent?.topic === 'comparison'
      ? documents
      : scopeToNamedInsurer(state.question, documents);
    const results = state.intent?.topic === 'comparison'
      ? await retrieveComparisonAcrossProducts(scopedDocuments, state.queries)
      : await retrieveAcrossApprovedDocuments(scopedDocuments, state.queries);
    const evidence = results.flatMap(({ hits }) => hits);
    return { evidence, queryEvidence: results, selectedPolicy: null, selectedDocument: null, resolutionError: null };
  }
  // Policy resolution is independent for the member and comparison plan. Resolve both
  // before searching so a comparison does not add an avoidable full lookup round-trip.
  const comparisonCode = state.intent?.secondaryPlanCode;
  const compareAll = state.intent?.topic === 'comparison' && comparisonCode === null;
  const [policy, comparison, available] = await Promise.all([
    findPolicyInForce(planCode, jurisdiction, treatmentDate),
    comparisonCode
      ? findPolicyInForce(comparisonCode, jurisdiction, treatmentDate)
      : Promise.resolve(null),
    compareAll ? findPoliciesInForce(jurisdiction, treatmentDate) : Promise.resolve([]),
  ]);
  if (!policy) {
    console.log(`→ retrieve  no ${planCode} ${jurisdiction} policy in force on ${treatmentDate}`);
    return { evidence: [], selectedPolicy: null, selectedDocument: null, resolutionError: null };
  }

  console.log(`→ retrieve  searches ${policy.title} ${policy.version}`);
  const comparisonPolicies = comparison
    ? [comparison]
    : available.filter((candidate) => candidate.id !== policy.id);
  const searches = [retrieveQueries(policy, state.queries, hybridSearch)];
  if (comparisonPolicies.length > 0) {
    for (const comparisonPolicy of comparisonPolicies) {
      console.log(`→ retrieve  comparison searches ${comparisonPolicy.title} ${comparisonPolicy.version}`);
      searches.push(retrieveQueries(comparisonPolicy, state.queries, hybridSearch));
    }
  } else if (state.intent?.topic === 'comparison') {
    console.log('→ retrieve  comparison: no additional in-force policies, searching the member\'s plan only');
  }
  const resultSets = await Promise.all(searches);
  const results = resultSets.flat();

  results.forEach(({ query, hits, error, documentTitle }) => {
    if (error) console.error(`    ${`"${query}"`.padEnd(36)} search failed: ${error}`);
    else console.log(`    ${`"${query}"`.padEnd(36)} ${documentTitle ? `[${shortTitle(documentTitle)}] ` : ''}${hits.map(heading).join(' | ')}`);
  });
  const evidence: SearchHit[] = results.flatMap(({ hits }) => hits);
  console.log(`            returns ${evidence.length} chunks`);
  return { evidence, queryEvidence: results, selectedPolicy: policy, selectedDocument: null, resolutionError: null, comparisonPolicy: comparisonPolicies[0] ?? null, comparisonPolicies };
}

/** Keep comparison evidence balanced: each wording gets a quota before CIS supplements. */
export async function retrieveComparisonAcrossProducts(
  documents: ProductDocument[],
  queries: string[],
  search: SearchFunction = hybridSearch,
) {
  const wordings = documents.filter((document) => document.documentType === 'POLICY_WORDING');
  const cisByWording = new Map(wordings.map((wording) => [
    wording.id,
    documents.filter((document) => document.documentType === 'CUSTOMER_INFORMATION_SHEET'
      && document.relatedWordingDocumentId === wording.id
      && document.relatedWordingDocumentType === 'POLICY_WORDING'),
  ]));

  return Promise.all(queries.map(async (query) => {
    const perProduct = await Promise.all(wordings.map(async (wording) => {
      const primary = await search(wording.id, query, HITS_PER_QUERY);
      const supplements = await Promise.all((cisByWording.get(wording.id) ?? []).map((cis) => search(cis.id, query, 1)));
      return [...primary, ...supplements.flat()];
    }));
    return { query, hits: perProduct.flat(), documentTitle: 'approved product comparison' };
  }));
}

async function retrieveAcrossApprovedDocuments(documents: ProductDocument[], queries: string[]) {
  const ids = documents.map((document) => document.id);
  const resultSets = await Promise.all(queries.map(async (query) => ({
    query,
    hits: await hybridSearchAcrossDocuments(ids, query, 10, async (documentId, text, limit) =>
      expandSearchContext(documentId, await hybridSearch(documentId, text, limit))),
  })));
  return resultSets.map(({ query, hits }) => ({
    query,
    hits,
    documentTitle: 'approved PDF corpus',
  }));
}

// When a customer clearly names exactly one insurer in a non-comparison question without
// selecting a document in the UI dropdown, restrict search to that insurer's documents.
const INSURER_ALIASES: Array<{ key: string; pattern: RegExp; matchDoc: (doc: ProductDocument) => boolean }> = [
  {
    key: 'hdfc',
    pattern: /\b(?:hdfc|ergo|optima)\b/i,
    matchDoc: (doc) => /hdfc|ergo/i.test(`${doc.insurer ?? ''} ${doc.sourceFilename}`),
  },
  {
    key: 'icici',
    pattern: /\b(?:icici|lombard)\b/i,
    matchDoc: (doc) => /icici|lombard/i.test(`${doc.insurer ?? ''} ${doc.sourceFilename}`),
  },
  {
    key: 'sbi',
    pattern: /\bsbi\b/i,
    matchDoc: (doc) => /sbi/i.test(`${doc.insurer ?? ''} ${doc.sourceFilename}`),
  },
  {
    key: 'aditya-birla',
    pattern: /\b(?:aditya\s+birla|adityabirla|activ\s*one)\b/i,
    matchDoc: (doc) => /aditya\s*birla|adityabirla|activ\s*one/i.test(`${doc.insurer ?? ''} ${doc.sourceFilename}`),
  },
];

function scopeToNamedInsurer(question: string, documents: ProductDocument[]): ProductDocument[] {
  const matched = INSURER_ALIASES.filter((alias) => alias.pattern.test(question));
  if (matched.length !== 1) return documents;
  const filtered = documents.filter(matched[0].matchDoc);
  return filtered.length > 0 ? filtered : documents;
}

// "Gold Health Plan (France)" → "GOLD"; keeps comparison logs readable.
function shortTitle(title: string): string {
  return title.split(' ')[0].toUpperCase();
}

// Preserve input order and successful results when an individual query fails. Every
// result carries the document it belongs to, so synthesis can tell two policies apart.
export async function retrieveQueries(
  document: Pick<{ id: string; title: string }, 'id' | 'title'>,
  queries: string[],
  search: SearchFunction = hybridSearch,
) {
  const settled = await Promise.allSettled(
    queries.map((query) => search(document.id, query, HITS_PER_QUERY)),
  );
  return Promise.all(settled.map(async (result, index) => result.status === 'fulfilled'
    ? { query: queries[index], hits: await expandSearchContext(document.id, result.value), documentTitle: document.title }
    : {
        query: queries[index],
        hits: [],
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
        documentTitle: document.title,
      }));
}
