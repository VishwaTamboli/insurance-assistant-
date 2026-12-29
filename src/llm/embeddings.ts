import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { PreTrainedModel, PreTrainedTokenizer } from '@huggingface/transformers';

// EmbeddingGemma's query and document prompts are part of the model's retrieval
// contract. Changing either prompt requires rebuilding every stored document vector.
export const EMBEDDING_MODEL = 'onnx-community/embeddinggemma-300m-ONNX';
export const EMBEDDING_DIMENSIONS = 768; // must match vector(768) in sql/001_policy_tables.sql
const MAX_INPUT_TOKENS = 2048;
const QUERY_PREFIX = 'task: search result | query: ';
const DOCUMENT_PREFIX = 'title: none | text: ';
const QUERY_EMBEDDINGS_LOG = resolve('search-query-embeddings.txt');

let tokenizer: PreTrainedTokenizer | null = null;
let model: PreTrainedModel | null = null;
let initialization: Promise<void> | null = null;
let lastInitError: string | null = null;

function isCloudHost(): boolean {
  return process.env.RENDER === 'true' || Boolean(process.env.VERCEL);
}

/**
 * Local ONNX embeddings (~1.1 GB fp32 or >512 MB runtime with q4) exceed Render Free Tier RAM
 * and Vercel's 250 MB serverless bundle limit. Enabled by default locally; on cloud hosts
 * only enabled when ENABLE_LOCAL_EMBEDDINGS=true.
 */
export function shouldUseLocalEmbeddings(): boolean {
  if (isCloudHost()) {
    return process.env.ENABLE_LOCAL_EMBEDDINGS === 'true';
  }
  return true;
}

export function isEmbeddingsReady(): boolean {
  return Boolean(tokenizer && model);
}

export function getEmbeddingsError(): string | null {
  return lastInitError;
}

const VALID_DTYPES = new Set(['fp32', 'fp16', 'q8', 'int8', 'uint8', 'q4', 'bnb4', 'q4f16']);
type ModelDtype = 'fp32' | 'fp16' | 'q8' | 'int8' | 'uint8' | 'q4' | 'bnb4' | 'q4f16';

function resolveDtype(): ModelDtype {
  const configured = process.env.EMBEDDING_DTYPE?.trim();
  if (configured && VALID_DTYPES.has(configured)) return configured as ModelDtype;
  return process.env.RENDER === 'true' ? 'q4' : 'fp32';
}

/** Load the tokenizer and ONNX session lazily so onnxruntime-node stays unloaded in low-RAM mode. */
export function initializeEmbeddings(): Promise<void> {
  if (initialization) return initialization;

  lastInitError = null;
  initialization = (async () => {
    const started = performance.now();
    // Computed specifier prevents bundlers/nft on Vercel from tracing onnxruntime-node (~287 MB).
    const transformersPkg = '@huggingface/' + 'transformers';
    const { AutoModel, AutoTokenizer, env } = (await import(transformersPkg)) as typeof import('@huggingface/transformers');
    // Keep model files outside node_modules and reuse them across process restarts.
    env.cacheDir = resolve(process.env.EMBEDDING_CACHE_DIR ?? '.cache/transformers');
    env.logLevel = 40; // errors only; application startup logs the important milestones.

    const dtype = resolveDtype();
    console.log(`[embeddings] loading ${EMBEDDING_MODEL} (dtype=${dtype})...`);
    const [loadedTokenizer, loadedModel] = await Promise.all([
      AutoTokenizer.from_pretrained(EMBEDDING_MODEL),
      AutoModel.from_pretrained(EMBEDDING_MODEL, { dtype }),
    ]);
    tokenizer = loadedTokenizer;
    model = loadedModel;
    lastInitError = null;
    console.log(`[embeddings] model ready in ${Math.round(performance.now() - started)}ms`);
  })().catch((error) => {
    initialization = null;
    lastInitError = (error instanceof Error ? error.message : String(error)).slice(0, 200);
    throw error;
  });

  return initialization;
}

export async function embedChunks(texts: string[]): Promise<number[][]> {
  return embedTexts(texts.map((text) => DOCUMENT_PREFIX + text));
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([QUERY_PREFIX + text]);
  if (!isCloudHost()) {
    void appendFile(
      QUERY_EMBEDDINGS_LOG,
      `${new Date().toISOString()}\nquery: ${text}\nembedding: [${vector.join(', ')}]\n\n`,
      'utf8',
    ).catch((error: unknown) => {
      console.warn('[embeddings] failed to write query embedding log:', error);
    });
  }
  return vector;
}

async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!tokenizer || !model) {
    await initializeEmbeddings();
  }
  if (!tokenizer || !model) {
    throw new Error('Embedding model failed to initialize.');
  }
  if (texts.length === 0) return [];

  const inputs = await tokenizer(texts, {
    padding: true,
    truncation: true,
    max_length: MAX_INPUT_TOKENS,
  });
  const outputs = await model(inputs);
  const sentenceEmbedding = (outputs as { sentence_embedding?: { data: ArrayLike<number>; dims: number[] } })
    .sentence_embedding;
  if (!sentenceEmbedding) {
    throw new Error('Embedding model did not return sentence_embedding output.');
  }

  const [batchSize, dimensions] = sentenceEmbedding.dims;
  if (batchSize !== texts.length || dimensions !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Got embedding shape [${sentenceEmbedding.dims.join(', ')}], expected ` +
        `[${texts.length}, ${EMBEDDING_DIMENSIONS}].`,
    );
  }

  const values = Array.from(sentenceEmbedding.data, Number);
  return Array.from({ length: batchSize }, (_, index) =>
    normalize(values.slice(index * dimensions, (index + 1) * dimensions)),
  );
}

function normalize(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!Number.isFinite(norm) || norm === 0) throw new Error('Embedding model returned an invalid vector.');
  return vector.map((value) => value / norm);
}
