import { EMBEDDING_DIMENSIONS } from '../llm/embeddings.ts';
import type { SourceDocument } from './policy-file.ts';

export interface StoredDocumentIdentity {
  id: string;
  documentType: string;
  sourceFilename: string | null;
  contentHash: string;
}

export function documentIdentity(document: SourceDocument): string {
  return `${document.documentType}:${document.sourceFilename}`;
}

export function shouldSkipStoredDocument(document: SourceDocument, stored: StoredDocumentIdentity | null): boolean {
  return Boolean(stored && stored.documentType === document.documentType && stored.sourceFilename === document.sourceFilename && stored.contentHash === document.contentHash);
}

export function assertEmbeddingDimensions(vectors: number[][]): void {
  for (const [index, vector] of vectors.entries()) {
    if (vector.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(`Embedding ${index} has ${vector.length} dimensions; expected ${EMBEDDING_DIMENSIONS}.`);
    }
  }
}
