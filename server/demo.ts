// Keeps the shared demo customer tidy: every few hours its bookings go back to a small sample history
// (two past visits and one coming up), so each visitor finds the same starting point.
import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { User } from './auth';
import { freeSlotsByDay } from './availability';
import { lockVenue } from './bookings';
import { loadVenue } from './catalog';
import { shiftDay, venueDayKey, venueDayStart, VENUE_UTC_OFFSET_MIN } from '../src/lib/rules';

export const DEMO_RESET_HOURS = 6;

/** Stable id and reference for a demo visit, so a repeated reset never doubles it up. */
function demoIds(key: string) {
  const h = createHash('sha256').update(key).digest('hex');
  return { id: `b-demo-${h.slice(0, 16)}`, ref: `SB-${h.slice(16, 22).toUpperCase()}` };
}

type Sample = { venue: string; services: string[]; staff: string; minutes: number; total: number; paid: number };
const PAST: (Sample & { daysAgo: number; atMin: number; method: 'visa' | 'mc' })[] = [
  {
    venue: 'driftwood',
    services: ['swed'],
    staff: 'grace',
    minutes: 60,
    total: 9500,
    paid: 9500,
    daysAgo: 12,
    atMin: 15 * 60,
    method: 'visa',
  },
  {
    venue: 'halcyon',
    services: ['silk'],
    staff: 'nia',
    minutes: 90,
    total: 6500,
    paid: 1625,
    daysAgo: 30,
    atMin: 10 * 60,
    method: 'mc',
  },
];

/** Resets the demo customer's bookings when the last reset is older than DEMO_RESET_HOURS. */
export async function resetDemoIfStale(c: pg.PoolClient, user: User, now = Date.now()) {
  if (!user.isDemo || user.role !== 'customer') return;
  const { rows } = await c.query<{ stale: boolean }>(
    `SELECT (demo_reset_at IS NULL OR demo_reset_at < now() - make_interval(hours => $2)) AS stale
     FROM users WHERE id = $1 FOR UPDATE`,
    [user.id, DEMO_RESET_HOURS],
  );
  if (!rows[0]?.stale) return;
  await c.query('DELETE FROM bookings WHERE user_id = $1', [user.id]);
  const today = venueDayKey(now, VENUE_UTC_OFFSET_MIN);
  for (const p of PAST) {
    const start = venueDayStart(shiftDay(today, -p.daysAgo)) + p.atMin * 60000;
    await c.query(
      `INSERT INTO bookings (id, ref, business_id, staff_id, user_id, customer_name, service_ids, start_at, end_at,
         minutes, total, paid, method, status)
       VALUES ($12, $13, $1, $3, $4, $5, $6, to_timestamp($2 / 1000.0), to_timestamp($7 / 1000.0), $8, $9, $10, $11,
         'booked')
       ON CONFLICT DO NOTHING`,
      [
        p.venue,
        start,
        p.staff,
        user.id,
        user.name,
        p.services,
        start + p.minutes * 60000,
        p.minutes,
        p.total,
        p.paid,
        p.method,
        demoIds(`${p.venue}|${start}`).id,
        demoIds(`${p.venue}|${start}`).ref,
      ],
    );
  }
  // One visit coming up: the first free hour at the barber three days from now.
  const v = await loadVenue(c, 'fade');
  await lockVenue(c, v.id);
  const days = [3, 4, 5].map((n) => shiftDay(today, n));
  const free = await freeSlotsByDay(c, v, { days, minutes: 60, staffIds: ['dre', 'jah'], now });
  const slot = days
    .map((d) => free[d].find((s) => (s.start - venueDayStart(d)) / 60000 >= 11 * 60) ?? free[d][0])
    .find(Boolean);
  if (slot) {
    await c.query(
      `INSERT INTO bookings (id, ref, business_id, staff_id, user_id, customer_name, service_ids, start_at, end_at,
         minutes, total, paid, method, status)
       VALUES ($6, $7, 'fade', $2, $3, $4, ARRAY['fade','beard'], to_timestamp($1 / 1000.0),
         to_timestamp($5 / 1000.0), 60, 3000, 0, 'venue', 'booked')
       ON CONFLICT DO NOTHING`,
      [
        slot.start,
        slot.staffIds[0],
        user.id,
        user.name,
        slot.start + 3600000,
        demoIds(`fade|${slot.start}`).id,
        demoIds(`fade|${slot.start}`).ref,
      ],
    );
  }
  await c.query('UPDATE users SET demo_reset_at = now() WHERE id = $1', [user.id]);
}
