import { pool } from '../db/pool.ts';

export const APPROVED_PDF_SOURCES = [
  'Aditya Birla.pdf',
  'Adityabirla CIS.pdf',
  'HDFC.pdf',
  'hdfc CIS.pdf',
  'ICICI.pdf',
  'SBI.pdf',
  'SBI CIS.pdf',
] as const;

export type ProductDocumentType = 'POLICY_WORDING' | 'CUSTOMER_INFORMATION_SHEET' | 'POLICY_SCHEDULE';

export interface ProductDocumentSelector {
  sourceFilename?: string;
  insurer?: string;
  product?: string;
  uin?: string;
  documentType?: ProductDocumentType;
  productVariant?: string | null;
}

export interface ProductDocument {
  id: string;
  title: string;
  documentType: ProductDocumentType;
  sourceFilename: string;
  insurer: string | null;
  product: string | null;
  productVariant: string | null;
  uin: string | null;
  pageCount: number | null;
  relatedWordingDocumentId: string | null;
  relatedWordingDocumentType: ProductDocumentType | null;
}

export type ProductDocumentResolution =
  | { kind: 'resolved'; document: ProductDocument }
  | { kind: 'not-found' | 'ambiguous'; message: string; candidates: ProductDocument[] };

type Query = <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }>;

const APPROVED_SOURCE_SET = new Set<string>(APPROVED_PDF_SOURCES);

export async function listApprovedProductDocuments(
  query: Query = <T>(text: string, values?: unknown[]) =>
    pool.query(text, values) as unknown as Promise<{ rows: T[] }>,
): Promise<ProductDocument[]> {
  const { rows } = await query<ProductDocument>(
    `SELECT d.id, d.title, d.document_type AS "documentType",
            d.source_filename AS "sourceFilename", d.insurer, d.product,
            d.product_variant AS "productVariant", d.uin, d.page_count AS "pageCount",
            d.related_wording_document_id AS "relatedWordingDocumentId",
            d.related_wording_document_type AS "relatedWordingDocumentType"
       FROM public.policy_documents d
      WHERE d.source_filename = ANY($1::text[])
      ORDER BY d.source_filename`,
    [APPROVED_PDF_SOURCES],
  );
  return rows;
}

function clean(value: string): string {
  return value.trim();
}

export async function resolveProductDocument(
  selector: ProductDocumentSelector,
  query: Query = <T>(text: string, values?: unknown[]) =>
    pool.query(text, values) as unknown as Promise<{ rows: T[] }>,
): Promise<ProductDocumentResolution> {
  const sourceFilename = selector.sourceFilename === undefined ? undefined : clean(selector.sourceFilename);
  if (sourceFilename !== undefined && !APPROVED_SOURCE_SET.has(sourceFilename)) {
    return { kind: 'not-found', message: `Source filename is not an approved PDF: ${sourceFilename}`, candidates: [] };
  }

  const documentType = selector.documentType ?? 'POLICY_WORDING';
  const conditions = [
    `d.source_filename = ANY($1::text[])`,
    `d.document_type = $2`,
  ];
  const values: unknown[] = [APPROVED_PDF_SOURCES, documentType];
  let parameter = 3;

  if (sourceFilename !== undefined) {
    conditions.push(`d.source_filename = $${parameter++}`);
    values.push(sourceFilename);
  }
  for (const [column, value] of [
    ['insurer', selector.insurer],
    ['product', selector.product],
    ['uin', selector.uin],
  ] as const) {
    if (value !== undefined) {
      conditions.push(`d.${column} = $${parameter++}`);
      values.push(clean(value));
    }
  }
  if (selector.productVariant !== undefined) {
    conditions.push(selector.productVariant === null
      ? 'd.product_variant IS NULL'
      : `d.product_variant = $${parameter++}`);
    if (selector.productVariant !== null) values.push(clean(selector.productVariant));
  }

  const { rows } = await query<ProductDocument>(
    `SELECT d.id, d.title, d.document_type AS "documentType",
            d.source_filename AS "sourceFilename", d.insurer, d.product,
            d.product_variant AS "productVariant", d.uin, d.page_count AS "pageCount",
            d.related_wording_document_id AS "relatedWordingDocumentId",
            d.related_wording_document_type AS "relatedWordingDocumentType"
       FROM public.policy_documents d
      WHERE ${conditions.join(' AND ')}
      ORDER BY d.source_filename`,
    values,
  );

  if (rows.length === 1) return { kind: 'resolved', document: rows[0] };
  if (rows.length === 0) {
    return { kind: 'not-found', message: 'No approved PDF matches the requested document identity.', candidates: [] };
  }
  return {
    kind: 'ambiguous',
    message: `Document selection is ambiguous: ${rows.length} approved PDFs match. Specify sourceFilename, UIN, documentType, or variant.`,
    candidates: rows,
  };
}
