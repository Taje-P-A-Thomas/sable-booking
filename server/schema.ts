// Creates the tables on first use (idempotent) and seeds the sample catalogue from src/lib/data.ts:
// businesses, services, staff and opening hours, plus the two shared demo accounts.
import type pg from 'pg';
import { businesses } from '../src/lib/data';
import { VENUE_UTC_OFFSET_MIN } from '../src/lib/rules';

/** Bump when the sample catalogue in data.ts changes, so the next cold start re-seeds it. */
export const SEED_VERSION = '2026-12-29.1';
export const DEMO_EMAIL = 'demo@sable.app';
export const DEMO_OWNER_EMAIL = 'venue@sable.app';
/** The venue the demo owner runs. */
export const DEMO_VENUE = 'halcyon';

const TABLES = `
CREATE TABLE IF NOT EXISTS app_meta (key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE IF NOT EXISTS businesses (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  tagline text NOT NULL,
  area text NOT NULL,
  address text NOT NULL,
  rating real NOT NULL,
  review_count integer NOT NULL,
  price_level smallint NOT NULL,
  deposit_pct smallint NOT NULL CHECK (deposit_pct BETWEEN 0 AND 100),
  free_cancel_hours smallint NOT NULL CHECK (free_cancel_hours >= 0),
  utc_offset_min smallint NOT NULL,
  sort smallint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS services (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  id text NOT NULL,
  name text NOT NULL,
  minutes integer NOT NULL CHECK (minutes > 0),
  price integer NOT NULL CHECK (price >= 0),
  note text,
  sort smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, id)
);
CREATE TABLE IF NOT EXISTS staff (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  id text NOT NULL,
  name text NOT NULL,
  role text NOT NULL,
  color text NOT NULL,
  sort smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, id)
);
CREATE TABLE IF NOT EXISTS opening_hours (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  open_min smallint NOT NULL,
  close_min smallint NOT NULL,
  PRIMARY KEY (business_id, weekday),
  CHECK (close_min > open_min)
);
CREATE TABLE IF NOT EXISTS users (
  id bigserial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  password_salt text NOT NULL,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner')),
  venue_id text REFERENCES businesses(id),
  is_demo boolean NOT NULL DEFAULT false,
  demo_reset_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS auth_attempts (
  id bigserial PRIMARY KEY,
  bucket text NOT NULL,
  ip_hash text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_attempts_recent ON auth_attempts(bucket, ip_hash, at);
CREATE TABLE IF NOT EXISTS bookings (
  id text PRIMARY KEY,
  ref text NOT NULL UNIQUE,
  business_id text NOT NULL REFERENCES businesses(id),
  staff_id text NOT NULL,
  user_id bigint REFERENCES users(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'booking' CHECK (kind IN ('booking', 'block', 'sample')),
  customer_name text NOT NULL DEFAULT '',
  service_ids text[] NOT NULL DEFAULT '{}',
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  minutes integer NOT NULL,
  total integer NOT NULL DEFAULT 0,
  paid integer NOT NULL DEFAULT 0,
  method text NOT NULL DEFAULT 'venue' CHECK (method IN ('visa', 'mc', 'venue', 'paypal')),
  paypal_order_id text UNIQUE,
  paypal_usd numeric(10, 2),
  paypal_checked boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled', 'arrived', 'no_show')),
  refunded integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, staff_id) REFERENCES staff(business_id, id),
  CHECK (end_at > start_at),
  CHECK (paid >= 0 AND paid <= total AND refunded >= 0 AND refunded <= paid)
);
CREATE INDEX IF NOT EXISTS bookings_venue_time ON bookings(business_id, start_at);
CREATE INDEX IF NOT EXISTS bookings_user_time ON bookings(user_id, start_at DESC);
CREATE TABLE IF NOT EXISTS seeded_days (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day date NOT NULL,
  PRIMARY KEY (business_id, day)
);
`;

// A second guard beside the transaction lock: Postgres itself refuses two live bookings for the same
// person at overlapping times. Needs the btree_gist extension; without it the lock still guards.
const NO_OVERLAP = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_overlap') THEN
    ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
      business_id WITH =, staff_id WITH =, tstzrange(start_at, end_at) WITH &&
    ) WHERE (status <> 'cancelled');
  END IF;
END $$;
`;

async function optional(c: pg.PoolClient, name: string, sql: string) {
  await c.query(`SAVEPOINT ${name}`);
  try {
    await c.query(sql);
    await c.query(`RELEASE SAVEPOINT ${name}`);
    return true;
  } catch {
    await c.query(`ROLLBACK TO SAVEPOINT ${name}`);
    return false;
  }
}

async function seedCatalogue(c: pg.PoolClient) {
  for (const [i, b] of businesses.entries()) {
    await c.query(
      `INSERT INTO businesses (id, name, category, tagline, area, address, rating, review_count, price_level,
         deposit_pct, free_cancel_hours, utc_offset_min, sort)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (id) DO UPDATE SET name = $2, category = $3, tagline = $4, area = $5, address = $6, rating = $7,
         review_count = $8, price_level = $9, deposit_pct = $10, free_cancel_hours = $11, utc_offset_min = $12, sort = $13`,
      [
        b.id,
        b.name,
        b.category,
        b.tagline,
        b.area,
        b.address,
        b.rating,
        b.reviewCount,
        b.price,
        b.depositPct,
        b.freeCancelHours,
        VENUE_UTC_OFFSET_MIN,
        i,
      ],
    );
    for (const [j, s] of b.services.entries()) {
      await c.query(
        `INSERT INTO services (business_id, id, name, minutes, price, note, sort) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (business_id, id) DO UPDATE SET name = $3, minutes = $4, price = $5, note = $6, sort = $7`,
        [b.id, s.id, s.name, s.minutes, s.price, s.note ?? null, j],
      );
    }
    for (const [j, s] of b.staff.entries()) {
      await c.query(
        `INSERT INTO staff (business_id, id, name, role, color, sort) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (business_id, id) DO UPDATE SET name = $3, role = $4, color = $5, sort = $6`,
        [b.id, s.id, s.name, s.role, s.color, j],
      );
    }
    await c.query('DELETE FROM opening_hours WHERE business_id = $1', [b.id]);
    for (let wd = 0; wd < 7; wd++) {
      if (b.closedDays.includes(wd)) continue;
      await c.query('INSERT INTO opening_hours (business_id, weekday, open_min, close_min) VALUES ($1,$2,$3,$4)', [
        b.id,
        wd,
        b.open * 60,
        b.close * 60,
      ]);
    }
  }
  // Shared demo accounts. They have no usable password: they sign in only through "Try the demo".
  await c.query(
    `INSERT INTO users (email, name, password_hash, password_salt, role, venue_id, is_demo)
     VALUES ($1, 'Alex Morgan', '', '', 'customer', NULL, true), ($2, 'Nia (Halcyon owner)', '', '', 'owner', $3, true)
     ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, venue_id = EXCLUDED.venue_id, is_demo = true`,
    [DEMO_EMAIL, DEMO_OWNER_EMAIL, DEMO_VENUE],
  );
}

/** Creates or updates the schema and catalogue. Safe to run on every cold start and from several at once. */
export async function ensureSchema(pool: pg.Pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(4120261229)');
    await c.query(TABLES);
    if (await optional(c, 'gist', 'CREATE EXTENSION IF NOT EXISTS btree_gist')) {
      await optional(c, 'overlap', NO_OVERLAP);
    }
    const { rows } = await c.query<{ value: string }>("SELECT value FROM app_meta WHERE key = 'seed_version'");
    if (rows[0]?.value !== SEED_VERSION) {
      await seedCatalogue(c);
      await c.query(
        `INSERT INTO app_meta (key, value) VALUES ('seed_version', $1)
         ON CONFLICT (key) DO UPDATE SET value = $1`,
        [SEED_VERSION],
      );
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
