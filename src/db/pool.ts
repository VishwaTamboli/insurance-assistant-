import pg from 'pg';
import { config } from '../config.ts';

function shouldUseSsl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') return true;
    return !isLocal;
  } catch {
    return false;
  }
}

// One connection pool for the whole process. Cloud Postgres hosts use TLS automatically
// while local Docker Postgres (localhost/127.0.0.1) connects without SSL.
const connectionString = config.databaseUrl;
export const pool = new pg.Pool({
  connectionString,
  ...(shouldUseSsl(connectionString) ? { ssl: { rejectUnauthorized: false } } : {}),
});
