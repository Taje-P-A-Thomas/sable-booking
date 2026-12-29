// Postgres access for the Vercel functions in api/. One small pool per warm function instance,
// created on first use from DATABASE_URL. Without DATABASE_URL every call fails with
// ServiceUnavailable, which the functions answer with 503 so the app falls back to on-device mode.
import pg from 'pg';
import { ensureSchema } from './schema';

export type Db = pg.Pool | pg.PoolClient;

/** The database isn't configured or can't be reached: the app keeps working on the device. */
export class ServiceUnavailable extends Error {
  constructor(message = 'The booking server is offline') {
    super(message);
    this.name = 'ServiceUnavailable';
  }
}

let pool: pg.Pool | null = null;
let ready: Promise<void> | null = null;

/** True for a database on this machine, which needs no TLS. */
export function isLocalUrl(url: string) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

function makePool() {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) throw new ServiceUnavailable('DATABASE_URL is not set');
  const p = new pg.Pool({
    connectionString: url,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    ssl: isLocalUrl(url) ? false : { rejectUnauthorized: true },
  });
  // An idle connection dropped by the server must not crash the function.
  p.on('error', () => {});
  return p;
}

/** The pool, with the schema created and the sample catalogue seeded on first use. */
export async function db(): Promise<pg.Pool> {
  if (!pool) pool = makePool();
  const p = pool;
  if (!ready) {
    ready = ensureSchema(p).catch((e: unknown) => {
      ready = null;
      throw e;
    });
  }
  try {
    await ready;
  } catch (e) {
    throw new ServiceUnavailable(`database not ready (${(e as Error).message})`);
  }
  return p;
}

/** Runs `fn` in one transaction on one connection; rolls back on any error. */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const p = await db();
  const c = await p.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Closes the pool (tests, and nothing else). */
export async function closeDb() {
  const p = pool;
  pool = null;
  ready = null;
  if (p) await p.end();
}
