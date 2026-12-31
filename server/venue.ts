// The venue owner's side: one day's bookings at their venue, marking visits arrived or no-show,
// and blocking time off (a break, a training session) so customers can't book it.
import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import type { User } from './auth';
import { backfillSamplePrices, busySpans, ensureSamples } from './availability';
import { lockVenue } from './bookings';
import { loadVenue, type Venue } from './catalog';
import type { Db } from './db';
import { HttpError, str } from './http';
import { isDayKey, venueDayKey, venueDayStart, venueWeekday, type ServerStatus } from '../src/lib/rules';

/** The demo owner can hold this many upcoming blocks at once; the oldest go first. */
export const DEMO_BLOCK_CAP = 8;
/** Arrivals can be marked from this long before the start. */
const ARRIVE_EARLY_MS = 2 * 3600000;

/** The owner's venue, or 403 for everyone else. */
export function ownerVenueId(user: User) {
  if (user.role !== 'owner' || !user.venueId) {
    throw new HttpError(403, 'not_owner', 'Only the venue team can open the venue view.');
  }
  return user.venueId;
}

type DayRow = {
  id: string;
  ref: string;
  kind: 'booking' | 'block' | 'sample';
  staff_id: string;
  customer_name: string;
  service_ids: string[];
  start_at: Date;
  minutes: number;
  total: number;
  paid: number;
  status: ServerStatus;
  note: string;
};

/** GET /api/venue?day=: every booking and block at the owner's venue that day, with totals. */
export async function venueDay(c: pg.PoolClient, user: User, rawDay: unknown, now = Date.now()) {
  const v = await loadVenue(c, ownerVenueId(user));
  const day = isDayKey(rawDay) ? rawDay : venueDayKey(now, v.utcOffsetMin);
  await ensureSamples(c, v, [day], now);
  await backfillSamplePrices(c, v.id);
  const from = venueDayStart(day, v.utcOffsetMin);
  const { rows } = await c.query<DayRow>(
    `SELECT id, ref, kind, staff_id, customer_name, service_ids, start_at, minutes, total, paid, status, note
     FROM bookings WHERE business_id = $1 AND start_at >= to_timestamp($2 / 1000.0) AND start_at < to_timestamp($3 / 1000.0)
     ORDER BY start_at, staff_id`,
    [v.id, from, from + 86400000],
  );
  const live = rows.filter((r) => r.kind !== 'block' && r.status !== 'cancelled');
  const hours = v.hours[venueWeekday(day)] ?? null;
  return {
    venue: { id: v.id, name: v.name, staff: v.staff, services: v.services.map(({ id, name }) => ({ id, name })) },
    day,
    hours,
    summary: {
      booked: live.length,
      arrived: live.filter((r) => r.status === 'arrived').length,
      noShow: live.filter((r) => r.status === 'no_show').length,
      expected: live.filter((r) => r.status !== 'no_show').reduce((a, r) => a + r.total, 0),
    },
    items: rows.map((r) => ({
      id: r.id,
      ref: r.ref,
      kind: r.kind,
      staffId: r.staff_id,
      customer: r.kind === 'block' ? '' : r.customer_name || 'Customer',
      serviceIds: r.service_ids,
      start: new Date(r.start_at).toISOString(),
      minutes: r.minutes,
      total: r.total,
      paid: r.paid,
      status: r.status,
      note: r.note,
    })),
  };
}

/** Which marks are allowed when, so a future visit can't be marked arrived by mistake. */
export function markBlocked(to: ServerStatus, row: { status: ServerStatus; startMs: number }, now = Date.now()) {
  if (row.status === 'cancelled') return 'This booking was cancelled.';
  if (to === 'arrived' && row.startMs - now > ARRIVE_EARLY_MS) return 'Arrivals can be marked from 2 hours before.';
  if (to === 'no_show' && row.startMs > now) return "A visit can only be a no-show once it's started.";
  if (to === 'booked' && row.status === 'booked') return 'Nothing to undo.';
  return null;
}

/** POST /api/venue { action: 'mark', id, status: 'arrived' | 'no_show' | 'booked' }. */
export async function markVisit(c: pg.PoolClient, user: User, body: Record<string, unknown>) {
  const venueId = ownerVenueId(user);
  const to = (['arrived', 'no_show', 'booked'] as const).find((s) => s === body.status);
  if (!to) throw new HttpError(400, 'invalid', 'Pick arrived, no-show or undo.');
  const { rows } = await c.query<{ status: ServerStatus; start_at: Date }>(
    `SELECT status, start_at FROM bookings WHERE id = $1 AND business_id = $2 AND kind <> 'block' FOR UPDATE`,
    [str(body.id).slice(0, 60), venueId],
  );
  if (!rows[0]) throw new HttpError(404, 'not_found', 'That booking is not at your venue.');
  const blocked = markBlocked(to, { status: rows[0].status, startMs: new Date(rows[0].start_at).getTime() });
  if (blocked) throw new HttpError(409, 'not_now', blocked);
  await c.query('UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1', [str(body.id), to]);
  return { id: str(body.id), status: to };
}

function checkBlock(v: Venue, body: Record<string, unknown>, now: number) {
  if (!isDayKey(body.day)) throw new HttpError(400, 'invalid', 'Pick a day.');
  if (!v.staff.some((s) => s.id === body.staffId)) throw new HttpError(400, 'invalid', 'Pick a team member.');
  const startMin = Number(body.startMin);
  const minutes = Number(body.minutes);
  const hours = v.hours[venueWeekday(body.day)];
  if (!hours) throw new HttpError(400, 'invalid', `${v.name} is closed that day.`);
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 480 || minutes % 15) {
    throw new HttpError(400, 'invalid', 'Block between 15 minutes and 8 hours, in 15-minute steps.');
  }
  if (!Number.isInteger(startMin) || startMin % 15 || startMin < hours.open || startMin + minutes > hours.close) {
    throw new HttpError(400, 'invalid', 'Keep the block inside opening hours.');
  }
  const start = venueDayStart(body.day, v.utcOffsetMin) + startMin * 60000;
  if (start < now) throw new HttpError(400, 'invalid', 'That time has already passed.');
  return { staffId: body.staffId as string, start, minutes, note: str(body.note).slice(0, 80) };
}

/** POST /api/venue { action: 'block', day, staffId, startMin, minutes, note }: takes the time off the booking grid. */
export async function blockTime(c: pg.PoolClient, user: User, body: Record<string, unknown>, now = Date.now()) {
  const v = await loadVenue(c, ownerVenueId(user));
  const b = checkBlock(v, body, now);
  await lockVenue(c, v.id);
  await ensureSamples(c, v, [body.day as string], now);
  const end = b.start + b.minutes * 60000;
  const clash = (await busySpans(c, v.id, b.start, end)).some((x) => x.staffId === b.staffId);
  if (clash) throw new HttpError(409, 'slot_taken', 'Someone is already booked in that time. Pick another.');
  if (user.isDemo) await tidyDemoBlocks(c, v.id);
  const id = 'k-' + randomBytes(8).toString('hex');
  await c.query(
    `INSERT INTO bookings (id, ref, business_id, staff_id, user_id, kind, start_at, end_at, minutes, note)
     VALUES ($1, $2, $3, $4, $5, 'block', to_timestamp($6 / 1000.0), to_timestamp($7 / 1000.0), $8, $9)`,
    [id, 'BLK-' + id.slice(2, 10).toUpperCase(), v.id, b.staffId, user.id, b.start, end, b.minutes, b.note],
  );
  return { id };
}

async function tidyDemoBlocks(c: Db, venueId: string) {
  await c.query(
    `DELETE FROM bookings WHERE id IN (
       SELECT id FROM bookings WHERE business_id = $1 AND kind = 'block' AND start_at > now()
       ORDER BY created_at DESC OFFSET $2)`,
    [venueId, DEMO_BLOCK_CAP - 1],
  );
}

/** POST /api/venue { action: 'unblock', id }: gives the time back to the booking grid. */
export async function unblockTime(c: pg.PoolClient, user: User, body: Record<string, unknown>) {
  const venueId = ownerVenueId(user);
  const { rowCount } = await c.query("DELETE FROM bookings WHERE id = $1 AND business_id = $2 AND kind = 'block'", [
    str(body.id).slice(0, 60),
    venueId,
  ]);
  if (!rowCount) throw new HttpError(404, 'not_found', 'That block is already gone.');
  return { id: str(body.id) };
}
