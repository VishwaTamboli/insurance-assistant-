import http from 'node:http';
import { ensureDatabaseReady } from '../db/bootstrap.ts';
import { initializeEmbeddings, shouldUseLocalEmbeddings } from '../llm/embeddings.ts';
import { handleApiRequest } from './router.ts';

// Local / standalone HTTP server wrapping the shared API router.
// Vercel Serverless Functions invoke the exact same router via src/api/vercel-entry.ts.
// start: npm run api   (or: npx tsx src/api/server.ts)

const PORT = Number(process.env.PORT ?? 8080);

const server = http.createServer((req, res) => {
  void handleApiRequest(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
  console.log('[api] routes: GET /api/health, POST /api/ask, POST /api/ask/stream, POST /api/cost/premium, POST /api/cost/claim');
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
