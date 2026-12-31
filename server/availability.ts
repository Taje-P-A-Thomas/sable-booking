// Real availability: a venue's opening hours minus every live booking and block in Postgres.
// To keep the sample venues looking lived-in, each day gets a fixed set of sample bookings from
// made-up customers the first time anyone looks at it (stored as real rows, kind 'sample').
import type { Db } from './db';
import type { Venue } from './catalog';
import { HttpError } from './http';
import {
  BOOKING_HORIZON_DAYS,
  computeSlots,
  isDayKey,
  shiftDay,
  venueDayKey,
  venueDayStart,
  venueWeekday,
  type BusySpan,
  type FreeSlot,
} from '../src/lib/rules';

const SAMPLE_NAMES = ['Shanice B.', 'Marlon T.', 'Andrea M.', 'Ricardo P.', 'Tia R.', 'Kerry-Ann S.', 'Paul D.'];

/** Small deterministic hash so the sample bookings are the same for everyone. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/**
 * The service a sample booking of `len` minutes stands for: one that fits in the time, picked by
 * `r` (0–1), or the venue's shortest service when none fits. Null for a venue with no services.
 */
export function sampleService(v: Venue, len: number, r: number) {
  if (!v.services.length) return null;
  const fits = v.services.filter((s) => s.minutes <= len);
  const pool = fits.length ? fits : [v.services.reduce((a, s) => (s.minutes < a.minutes ? s : a))];
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))];
}

export type SampleSpan = BusySpan & { name: string; serviceId: string | null; price: number };

/** The sample bookings for one venue day: roughly a third of each person's half-hours. */
export function sampleSpans(v: Venue, day: string) {
  const hours = v.hours[venueWeekday(day)];
  const out: SampleSpan[] = [];
  if (!hours) return out;
  const base = venueDayStart(day, v.utcOffsetMin);
  for (const s of v.staff) {
    let t = hours.open;
    while (t < hours.close) {
      const r = hash(`${v.id}|${s.id}|${day}|${t}`);
      if (r < 0.32) {
        const len = Math.min(r < 0.12 ? 90 : r < 0.22 ? 60 : 30, hours.close - t);
        const start = base + t * 60000;
        // Each sample stands for a real service, so the owner's "Expected" total adds up.
        const svc = sampleService(v, len, hash(`${v.id}|${s.id}|${day}|${t}|service`));
        out.push({
          staffId: s.id,
          start,
          end: start + len * 60000,
          name: SAMPLE_NAMES[Math.floor(r * 1000) % 7],
          serviceId: svc?.id ?? null,
          price: svc?.price ?? 0,
        });
        t += len;
      } else t += 30;
    }
  }
  return out;
}

/** Makes sure the sample bookings exist for these days (once per venue day, safe to run concurrently). */
export async function ensureSamples(c: Db, v: Venue, days: string[], now = Date.now()) {
  const today = venueDayKey(now, v.utcOffsetMin);
  const wanted = days.filter((d) => d >= shiftDay(today, -7) && d <= shiftDay(today, BOOKING_HORIZON_DAYS));
  if (!wanted.length) return;
  const { rows } = await c.query<{ day: string }>(
    `INSERT INTO seeded_days (business_id, day) SELECT $1, d::date FROM unnest($2::text[]) AS d
     ON CONFLICT DO NOTHING RETURNING to_char(day, 'YYYY-MM-DD') AS day`,
    [v.id, wanted],
  );
  const spans = rows.flatMap((r) => sampleSpans(v, r.day));
  if (!spans.length) return;
  // One insert for every new day; a sample never lands on top of a real booking or block.
  await c.query(
    `INSERT INTO bookings (id, ref, business_id, staff_id, kind, customer_name, service_ids, start_at, end_at, minutes, total, status)
     SELECT 's-' || md5($1 || x.staff || x.st::text), 'SMP-' || upper(substr(md5($1 || x.staff || x.st::text), 1, 8)),
            $1, x.staff, 'sample', x.name, CASE WHEN x.svc IS NULL THEN '{}'::text[] ELSE ARRAY[x.svc] END,
            to_timestamp(x.st / 1000.0), to_timestamp(x.en / 1000.0), ((x.en - x.st) / 60000)::int, x.price, 'booked'
     FROM unnest($2::text[], $3::bigint[], $4::bigint[], $5::text[], $6::text[], $7::int[])
       AS x(staff, st, en, name, svc, price)
     WHERE NOT EXISTS (
       SELECT 1 FROM bookings b WHERE b.business_id = $1 AND b.staff_id = x.staff AND b.status <> 'cancelled'
         AND b.start_at < to_timestamp(x.en / 1000.0) AND b.end_at > to_timestamp(x.st / 1000.0))
     ON CONFLICT DO NOTHING`,
    [
      v.id,
      spans.map((s) => s.staffId),
      spans.map((s) => s.start),
      spans.map((s) => s.end),
      spans.map((s) => s.name),
      spans.map((s) => s.serviceId),
      spans.map((s) => s.price),
    ],
  );
  if (Math.random() < 0.02) {
    await c.query("DELETE FROM bookings WHERE kind = 'sample' AND end_at < now() - interval '30 days'");
    await c.query('DELETE FROM seeded_days WHERE day < current_date - 30');
  }
}

/**
 * Gives sample bookings made before samples carried a service (no service, total 0) the venue
 * service closest to their length and its price. Idempotent: once filled, a row is left alone.
 */
export async function backfillSamplePrices(c: Db, venueId: string) {
  await c.query(
    `UPDATE bookings b SET (service_ids, total) = (
       SELECT ARRAY[s.id], s.price FROM services s WHERE s.business_id = b.business_id
       ORDER BY (s.minutes <= b.minutes) DESC, abs(s.minutes - b.minutes), s.sort LIMIT 1)
     WHERE b.business_id = $1 AND b.kind = 'sample' AND b.total = 0 AND b.paid = 0
       AND cardinality(b.service_ids) = 0
       AND EXISTS (SELECT 1 FROM services s WHERE s.business_id = b.business_id)`,
    [venueId],
  );
}

/** Every live booking and block for a venue between two times, optionally leaving one booking out. */
export async function busySpans(c: Db, venueId: string, from: number, to: number, ignoreId?: string | null) {
  const { rows } = await c.query<{ staff_id: string; st: string; en: string }>(
    `SELECT staff_id, (extract(epoch FROM start_at) * 1000)::bigint AS st, (extract(epoch FROM end_at) * 1000)::bigint AS en
     FROM bookings WHERE business_id = $1 AND status <> 'cancelled' AND start_at < to_timestamp($3 / 1000.0)
       AND end_at > to_timestamp($2 / 1000.0) AND id <> $4`,
    [venueId, from, to, ignoreId || ''],
  );
  return rows.map((r) => ({ staffId: r.staff_id, start: Number(r.st), end: Number(r.en) }));
}

/** Which staff to look at: one person, or everyone ('any'). */
export function staffChoice(v: Venue, raw: unknown) {
  if (raw === undefined || raw === null || raw === '' || raw === 'any') return v.staff.map((s) => s.id);
  if (typeof raw === 'string' && v.staff.some((s) => s.id === raw)) return [raw];
  throw new HttpError(400, 'invalid', 'That team member is not at this place.');
}

/** Free start times per venue day for a visit of `minutes`. */
export async function freeSlotsByDay(
  c: Db,
  v: Venue,
  input: { days: string[]; minutes: number; staffIds: string[]; ignoreId?: string | null; now?: number },
) {
  const now = input.now ?? Date.now();
  await ensureSamples(c, v, input.days, now);
  const out: Record<string, FreeSlot[]> = {};
  if (!input.days.length) return out;
  const starts = input.days.map((d) => venueDayStart(d, v.utcOffsetMin));
  const busy = await busySpans(c, v.id, Math.min(...starts), Math.max(...starts) + 86400000, input.ignoreId);
  input.days.forEach((day, i) => {
    const hours = v.hours[venueWeekday(day)];
    out[day] = hours
      ? computeSlots({
          dayStart: starts[i],
          openMin: hours.open,
          closeMin: hours.close,
          minutes: input.minutes,
          staffIds: input.staffIds,
          busy,
          now,
        })
      : [];
  });
  return out;
}

/** Reads ?from=YYYY-MM-DD&days=N into a list of venue days (at most 31, never past the booking horizon). */
export function dayRange(from: unknown, count: unknown, v: Venue, now = Date.now()) {
  const today = venueDayKey(now, v.utcOffsetMin);
  const start = isDayKey(from) && from > today ? from : today;
  const n = Math.max(1, Math.min(31, Number.parseInt(String(count ?? '21'), 10) || 21));
  const last = shiftDay(today, BOOKING_HORIZON_DAYS);
  return Array.from({ length: n }, (_, i) => shiftDay(start, i)).filter((d) => d <= last);
}

/** Slots as the app receives them: ISO start time and free staff. */
export const slotsOut = (slots: FreeSlot[]) =>
  slots.map((s) => ({ start: new Date(s.start).toISOString(), staffIds: s.staffIds }));
