import type { SourceDocument } from './policy-file.ts';

export interface DocumentRelationship {
  cisFilename: string;
  wordingFilename: string;
}

/** Only exact, verified product-level matches may create a CIS -> wording relation.
 * Aditya Birla is deliberately absent because VYTL equivalence is unresolved. */
export function verifiedRelationships(documents: SourceDocument[]): DocumentRelationship[] {
  const byName = new Map(documents.map((document) => [document.sourceFilename, document]));
  return documents
    .filter((document) => document.documentType === 'CUSTOMER_INFORMATION_SHEET' && document.relationshipVerified)
    .map((cis) => {
      const wording = cis.relatedWordingFilename ? byName.get(cis.relatedWordingFilename) : undefined;
      if (!wording || wording.documentType !== 'POLICY_WORDING') {
        throw new Error(`${cis.sourceFilename}: verified wording relationship is missing or is not POLICY_WORDING`);
      }
      for (const field of ['insurer', 'product', 'uin'] as const) {
        if (!cis[field] || cis[field] !== wording[field]) {
          throw new Error(`${cis.sourceFilename}: ${field} does not match ${wording.sourceFilename}`);
        }
      }
      if (cis.variant !== wording.variant && wording.variant !== null) {
        throw new Error(`${cis.sourceFilename}: product variant does not match ${wording.sourceFilename}`);
      }
      return { cisFilename: cis.sourceFilename, wordingFilename: wording.sourceFilename };
    });
}
