import http from 'node:http';
import { answerQuestion, HttpError, parseAskBody } from './handlers/ask.ts';
import { handleAskStream } from './handlers/stream.ts';
import {
  estimatePremiums,
  simulateClaimCost,
  type CityZone,
  type FamilyType,
} from '../cost/estimator.ts';
import { pool } from '../db/pool.ts';
import { ensureDatabaseReady, getBootstrapStatus } from '../db/bootstrap.ts';
import { listApprovedProductDocuments } from '../retrieval/product-document.ts';
import {
  getEmbeddingsError,
  initializeEmbeddings,
  isEmbeddingsReady,
  shouldUseLocalEmbeddings,
} from '../llm/embeddings.ts';

// The API server: a small node:http wrapper around the LangGraph app. REST only for now —
// the SSE endpoint (POST /api/ask/stream) plugs into the same routing in step 2.
// start: npm run api   (or: npx tsx src/api/server.ts)

const PORT = Number(process.env.PORT ?? 8080);

// Read the whole body, refusing anything that isn't a modest JSON object. 10 KB is far
// more than a question, planCode, jurisdiction and a date ever need.
const MAX_BODY_BYTES = 10_000;

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let received = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim().length === 0) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, 'Request body must be valid JSON.'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'Failed to read the request body.')));
  });
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS });
  res.end(JSON.stringify(body));
}

function sanitizeDbError(error: unknown): string {
  if (error && typeof error === 'object') {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : null;
    if (code) return code;
  }
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-url]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

async function route(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  if (pathname === '/api/health') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Use GET for /api/health.' });
      return;
    }
    let dbReady = false;
    let documentCount: number | undefined;
    let approvedDocumentCount = 0;
    let dbError: string | undefined;
    try {
      const result = await pool.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM public.policy_documents',
      );
      dbReady = true;
      documentCount = result.rows[0]?.count ?? 0;
    } catch (error) {
      dbError = sanitizeDbError(error);
    }
    if (dbReady) {
      try {
        approvedDocumentCount = (await listApprovedProductDocuments()).length;
      } catch {
        approvedDocumentCount = 0;
      }
    }
    const useLocal = shouldUseLocalEmbeddings();
    const embeddingsError = getEmbeddingsError();
    const bootstrap = getBootstrapStatus();
    sendJson(res, 200, {
      status: 'ok',
      dbReady,
      ...(documentCount !== undefined ? { documentCount } : {}),
      approvedDocumentCount,
      bootstrapReady: bootstrap.ready,
      ...(bootstrap.error ? { bootstrapError: bootstrap.error } : {}),
      ...(dbError ? { dbError } : {}),
      searchMode: useLocal ? 'hybrid' : 'keyword',
      embeddingsReady: isEmbeddingsReady(),
      ...(embeddingsError ? { embeddingsError } : {}),
    });
    return;
  }

  if (pathname === '/api/ask') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /api/ask.' });
      return;
    }
    const input = parseAskBody(await readJsonBody(req));
    const answer = await answerQuestion(input);
    sendJson(res, 200, answer);
    return;
  }

  if (pathname === '/api/ask/stream') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /api/ask/stream.' });
      return;
    }
    const input = parseAskBody(await readJsonBody(req));
    await handleAskStream(req, res, input);
    return;
  }

  if (pathname === '/api/cost/premium') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /api/cost/premium.' });
      return;
    }
    const body = await readJsonBody(req);
    if (typeof body !== 'object' || body === null) {
      throw new HttpError(400, 'Request body must be a JSON object.');
    }
    const data = body as Record<string, unknown>;
    const age = Number(data.age);
    const sumInsuredLakhs = Number(data.sumInsuredLakhs);
    const voluntaryCopayPercent = Number(data.voluntaryCopayPercent ?? 0);
    if (!Number.isFinite(age) || !Number.isFinite(sumInsuredLakhs) || !Number.isFinite(voluntaryCopayPercent)) {
      throw new HttpError(400, 'age, sumInsuredLakhs, and voluntaryCopayPercent must be valid numbers.');
    }
    const zone = typeof data.zone === 'string' ? (data.zone as CityZone) : 'tier1';
    const familyType = typeof data.familyType === 'string' ? (data.familyType as FamilyType) : 'individual';
    sendJson(res, 200, estimatePremiums({ age, sumInsuredLakhs, zone, familyType, voluntaryCopayPercent }));
    return;
  }

  if (pathname === '/api/cost/claim') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /api/cost/claim.' });
      return;
    }
    const body = await readJsonBody(req);
    if (typeof body !== 'object' || body === null) {
      throw new HttpError(400, 'Request body must be a JSON object.');
    }
    const data = body as Record<string, unknown>;
    const hospitalBill = Number(data.hospitalBill);
    const sumInsured = Number(data.sumInsured);
    const ambulanceExpense = Number(data.ambulanceExpense ?? 0);
    const consumablesPercent = Number(data.consumablesPercent ?? 0);
    const voluntaryCopayPercent = Number(data.voluntaryCopayPercent ?? 0);
    const deductible = Number(data.deductible ?? 0);
    if (
      !Number.isFinite(hospitalBill)
      || !Number.isFinite(sumInsured)
      || !Number.isFinite(ambulanceExpense)
      || !Number.isFinite(consumablesPercent)
      || !Number.isFinite(voluntaryCopayPercent)
      || !Number.isFinite(deductible)
    ) {
      throw new HttpError(400, 'Numeric claim simulation fields must be valid numbers.');
    }
    sendJson(
      res,
      200,
      simulateClaimCost({
        hospitalBill,
        sumInsured,
        ambulanceExpense,
        consumablesPercent,
        voluntaryCopayPercent,
        deductible,
        higherZoneTreatment: Boolean(data.higherZoneTreatment),
        hasConsumablesRider: Boolean(data.hasConsumablesRider),
      }),
    );
    return;
  }

  sendJson(
    res,
    404,
    {
      error: 'Not found. Available routes: GET /api/health, POST /api/ask, POST /api/ask/stream, POST /api/cost/premium, POST /api/cost/claim.',
    },
  );
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  route(req, res, pathname).catch((error: unknown) => {
    if (error instanceof HttpError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    console.error(`[api] ${req.method} ${pathname} failed:`, error);
    // The response may already have started if the failure happened mid-stream.
    if (res.headersSent) {
      res.end();
      return;
    }
    sendJson(res, 500, { error: 'Something went wrong answering your question. Please try again.' });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
  console.log('[api] routes: GET /api/health, POST /api/ask, POST /api/ask/stream');
  void ensureDatabaseReady().catch((error) => {
    console.error('[api] database bootstrap failed:', error);
  });
  if (!shouldUseLocalEmbeddings()) {
    console.log('[api] running in low-memory keyword search mode (set ENABLE_LOCAL_EMBEDDINGS=true on instances with >=2GB RAM)');
    return;
  }
  void initializeEmbeddings().catch((error) => {
    console.error('[api] background embeddings init failed:', error);
  });
});
