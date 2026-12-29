// Accounts: email + password (scrypt with a per-user salt), sessions as random tokens of which only
// the SHA-256 hash is stored, a per-IP sign-in limit kept in Postgres, and the shared demo accounts.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Db } from './db';
import { bearer, clientIp, HttpError, str } from './http';
import { DEMO_EMAIL, DEMO_OWNER_EMAIL } from './schema';

export const SESSION_DAYS = 30;
/** Sign-ins and sign-ups allowed per IP address in RATE_WINDOW_MIN minutes. */
export const RATE_LIMIT = 10;
/** One-tap demo sign-ins allowed per IP address in RATE_WINDOW_MIN minutes. */
export const DEMO_RATE_LIMIT = 30;
export const RATE_WINDOW_MIN = 10;

export type Role = 'customer' | 'owner';
export type User = { id: string; email: string; name: string; role: Role; venueId: string | null; isDemo: boolean };
type UserRow = { id: string; email: string; name: string; role: Role; venue_id: string | null; is_demo: boolean };

const toUser = (r: UserRow): User => ({
  id: String(r.id),
  email: r.email,
  name: r.name,
  role: r.role,
  venueId: r.venue_id,
  isDemo: r.is_demo,
});

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function scryptHex(password: string, salt: string) {
  return new Promise<string>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve(key.toString('hex')),
    ),
  );
}

/** A fresh salt and the scrypt hash of `password`. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: await scryptHex(password, salt) };
}

/** Compares in constant time. Accounts without a password (the demo ones) never match. */
export async function verifyPassword(password: string, hash: string, salt: string) {
  const got = Buffer.from(await scryptHex(password, salt || 'no-salt'), 'hex');
  const want = Buffer.from(hash || '', 'hex');
  return want.length === got.length && want.length > 0 && timingSafeEqual(got, want);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Checks sign-up details; returns the cleaned values or throws with a clear message. */
export function validateSignUp(body: Record<string, unknown>) {
  const email = str(body.email).toLowerCase();
  const name = str(body.name).replace(/\s+/g, ' ');
  const password = typeof body.password === 'string' ? body.password : '';
  if (!name) throw new HttpError(400, 'invalid', 'Enter your name.', { field: 'name' });
  if (name.length > 60) throw new HttpError(400, 'invalid', 'Keep your name under 60 characters.', { field: 'name' });
  if (!EMAIL.test(email) || email.length > 254) {
    throw new HttpError(400, 'invalid', 'Enter a valid email address.', { field: 'email' });
  }
  if (password.length < 8) {
    throw new HttpError(400, 'invalid', 'Use a password of at least 8 characters.', { field: 'password' });
  }
  if (password.length > 200) throw new HttpError(400, 'invalid', 'That password is too long.', { field: 'password' });
  return { email, name, password };
}

/** Counts this attempt and refuses once an IP has made `limit` in the window. */
export async function rateLimit(c: Db, request: Request, bucket: string, limit: number) {
  const ip = sha256(`sable|${clientIp(request)}`);
  const { rows } = await c.query<{ n: string }>(
    `SELECT count(*) AS n FROM auth_attempts WHERE bucket = $1 AND ip_hash = $2 AND at > now() - make_interval(mins => $3)`,
    [bucket, ip, RATE_WINDOW_MIN],
  );
  if (Number(rows[0].n) >= limit) {
    throw new HttpError(429, 'rate_limited', `Too many tries. Wait ${RATE_WINDOW_MIN} minutes and try again.`);
  }
  await c.query('INSERT INTO auth_attempts (bucket, ip_hash) VALUES ($1, $2)', [bucket, ip]);
  if (Math.random() < 0.05) await c.query("DELETE FROM auth_attempts WHERE at < now() - interval '1 day'");
}

/** Starts a session and returns its token. Only the token's hash is stored. */
export async function createSession(c: Db, userId: string) {
  const token = randomBytes(32).toString('base64url');
  await c.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [sha256(token), userId, SESSION_DAYS],
  );
  if (Math.random() < 0.05) await c.query('DELETE FROM sessions WHERE expires_at < now()');
  return token;
}

/** The signed-in user for this request, or null. */
export async function currentUser(c: Db, request: Request): Promise<User | null> {
  const token = bearer(request);
  if (!token) return null;
  const { rows } = await c.query<UserRow>(
    `SELECT u.id, u.email, u.name, u.role, u.venue_id, u.is_demo FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  return rows[0] ? toUser(rows[0]) : null;
}

export async function requireUser(c: Db, request: Request) {
  const user = await currentUser(c, request);
  if (!user) throw new HttpError(401, 'signed_out', 'Sign in again to carry on.');
  return user;
}

export async function signUp(c: Db, request: Request, body: Record<string, unknown>) {
  const { email, name, password } = validateSignUp(body);
  await rateLimit(c, request, 'signin', RATE_LIMIT);
  const { hash, salt } = await hashPassword(password);
  const { rows } = await c.query<UserRow>(
    `INSERT INTO users (email, name, password_hash, password_salt) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role, venue_id, is_demo`,
    [email, name, hash, salt],
  );
  if (!rows[0]) {
    throw new HttpError(409, 'email_taken', 'That email already has an account. Sign in instead.', { field: 'email' });
  }
  const user = toUser(rows[0]);
  return { user, token: await createSession(c, user.id) };
}

export async function signIn(c: Db, request: Request, body: Record<string, unknown>) {
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) throw new HttpError(400, 'invalid', 'Enter your email and password.');
  await rateLimit(c, request, 'signin', RATE_LIMIT);
  const { rows } = await c.query<UserRow & { password_hash: string; password_salt: string }>(
    `SELECT id, email, name, role, venue_id, is_demo, password_hash, password_salt FROM users WHERE email = $1`,
    [email.slice(0, 254)],
  );
  const row = rows[0];
  const ok = await verifyPassword(password.slice(0, 200), row?.password_hash ?? '', row?.password_salt ?? '');
  if (!row || !ok) throw new HttpError(401, 'wrong_password', "That email and password don't match.");
  const user = toUser(row);
  return { user, token: await createSession(c, user.id) };
}

/** Signs in to one of the shared demo accounts: a customer, or the owner of the demo venue. */
export async function demoSignIn(c: Db, request: Request, as: 'customer' | 'owner') {
  await rateLimit(c, request, 'demo', DEMO_RATE_LIMIT);
  const { rows } = await c.query<UserRow>(
    'SELECT id, email, name, role, venue_id, is_demo FROM users WHERE email = $1',
    [as === 'owner' ? DEMO_OWNER_EMAIL : DEMO_EMAIL],
  );
  if (!rows[0]) throw new HttpError(503, 'offline', 'The demo account is not ready yet. Try again.');
  const user = toUser(rows[0]);
  return { user, token: await createSession(c, user.id) };
}

export async function signOut(c: Db, request: Request) {
  const token = bearer(request);
  if (token) await c.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}
