import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The policies/ folder at the project root.
export const policiesDir = fileURLToPath(new URL('../../policies/', import.meta.url));

export type DocumentType = 'POLICY_WORDING' | 'CUSTOMER_INFORMATION_SHEET' | 'POLICY_SCHEDULE';

export interface SourceDocument {
  path: string;
  documentType: DocumentType;
  sourceFilename: string;
  contentHash: string;
  insurer: string | null;
  product: string | null;
  variant: string | null;
  uin: string | null;
  relationshipVerified: boolean;
  relatedWordingFilename: string | null;
}

const RETIRED_FICTIONAL = new Set([
  'gold-fr-2026.md', 'gold-fr-2025.md', 'silver-fr-2026.md',
  'essential-fr-2026.md', 'platinum-fr-2026.md', 'gold-us-2026.md',
]);

const PDF_METADATA: Record<string, Omit<SourceDocument, 'path' | 'sourceFilename' | 'contentHash'>> = {
  'Aditya Birla.pdf': { documentType: 'POLICY_WORDING', insurer: 'Aditya Birla Health Insurance Co. Limited', product: 'Activ One', variant: null, uin: 'ADIHLIP27048V022627', relationshipVerified: false, relatedWordingFilename: null },
  // The CIS identifies VYTL, while the wording does not independently identify that variant.
  'Adityabirla CIS.pdf': { documentType: 'CUSTOMER_INFORMATION_SHEET', insurer: 'Aditya Birla Health Insurance Co. Limited', product: 'Activ One', variant: 'VYTL', uin: 'ADIHLIP27048V022627', relationshipVerified: false, relatedWordingFilename: null },
  'HDFC.pdf': { documentType: 'POLICY_WORDING', insurer: 'HDFC ERGO General Insurance Company Limited', product: 'HDFC ERGO Group Health Insurance', variant: null, uin: 'HDFHLGP24095V032425', relationshipVerified: false, relatedWordingFilename: null },
  'hdfc CIS.pdf': { documentType: 'CUSTOMER_INFORMATION_SHEET', insurer: 'HDFC ERGO General Insurance Company Limited', product: 'HDFC ERGO Group Health Insurance', variant: null, uin: 'HDFHLGP24095V032425', relationshipVerified: true, relatedWordingFilename: 'HDFC.pdf' },
  'ICICI.pdf': { documentType: 'POLICY_WORDING', insurer: 'ICICI Lombard General Insurance Company Limited', product: 'Complete Health Insurance', variant: null, uin: 'ICIHLIP25035V082425', relationshipVerified: false, relatedWordingFilename: null },
  'SBI.pdf': { documentType: 'POLICY_WORDING', insurer: 'SBI General Insurance Company Limited', product: 'SBI General Health Alpha', variant: null, uin: 'SBIHLIP26038V012526', relationshipVerified: false, relatedWordingFilename: null },
  'SBI CIS.pdf': { documentType: 'CUSTOMER_INFORMATION_SHEET', insurer: 'SBI General Insurance Company Limited', product: 'SBI General Health Alpha', variant: null, uin: 'SBIHLIP26038V012526', relationshipVerified: true, relatedWordingFilename: 'SBI.pdf' },
};

export function isRetiredFictionalSource(path: string): boolean {
  return RETIRED_FICTIONAL.has(path.split('/').pop() ?? '');
}

export async function listSourceDocuments(): Promise<SourceDocument[]> {
  const names = (await readdir(policiesDir)).filter((name) => name.endsWith('.pdf') && PDF_METADATA[name]).sort();
  return Promise.all(names.map(async (sourceFilename) => {
    const bytes = await readFile(join(policiesDir, sourceFilename));
    return { path: join(policiesDir, sourceFilename), sourceFilename, contentHash: createHash('sha256').update(bytes).digest('hex'), ...PDF_METADATA[sourceFilename] };
  }));
}

/** Active product-document discovery. Historical Markdown fixtures are intentionally
 * not part of this API. */
export async function listActiveDocuments(): Promise<SourceDocument[]> {
  return listSourceDocuments();
}

// The header at the top of each policy file, between the two `---` lines.
// One field per column of policy_documents.
export interface PolicyHeader {
  planCode: string;           // "GOLD"
  jurisdiction: string;       // "FR"
  version: string;            // "2026.1"
  title: string;              // "Gold Health Plan (France)"
  effectiveFrom: string;      // "2026-01-01"
  effectiveTo: string | null; // "2025-12-31", or null = still in force
}

export interface PolicyFile {
  path: string;
  header: PolicyHeader;
  body: string;        // the policy text below the header
  contentHash: string; // SHA-256 of the whole file: 64 hex characters
}

/** @deprecated Markdown lesson fixtures are not active sources. */
export async function listPolicyFiles(): Promise<string[]> {
  return [];
}

export async function readPolicyFile(path: string): Promise<PolicyFile> {
  const text = await readFile(path, 'utf8');
  const { fields, body } = splitHeader(text, path);

  function required(key: string): string {
    if (!fields[key]) throw new Error(`${path}: header is missing "${key}"`);
    return fields[key];
  }

  return {
    path,
    header: {
      planCode: required('plan_code'),
      jurisdiction: required('jurisdiction'),
      version: required('version'),
      title: required('title'),
      effectiveFrom: required('effective_from'),
      effectiveTo: fields.effective_to || null, // empty in the file = still in force
    },
    body,
    // Hash the whole file, header included: if someone later sets effective_to on
    // a policy, that's a change too and the file gets ingested again.
    contentHash: createHash('sha256').update(text).digest('hex'),
  };
}

// "---\nplan_code: GOLD\n...\n---\n# Title..."
//   → { fields: { plan_code: 'GOLD', ... }, body: '# Title...' }
function splitHeader(text: string, path: string) {
  // The header is everything between a `---` on the first line and the next `---` line.
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`${path}: no header (--- ... ---) at the top of the file`);

  const fields: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }

  return { fields, body: text.slice(match[0].length).trim() };
}
