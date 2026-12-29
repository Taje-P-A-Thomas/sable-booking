// Customer bookings on the server: create (priced and checked here, never trusted from the app),
// list one account's history, reschedule and cancel under the venue's rules.
import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import type { User } from './auth';
import { freeSlotsByDay, slotsOut, staffChoice } from './availability';
import { loadVenue, priceServices, type Venue } from './catalog';
import type { Db } from './db';
import { HttpError, str } from './http';
import { usdFromJmd, isOrderId, isRef } from '../src/lib/paypal';
import { verifyPaypalOrder, type PaypalCheck } from '../src/lib/paypalVerify';
import {
  amountDue,
  BOOKING_HORIZON_DAYS,
  changeBlocked,
  refundFor,
  SLOT_STEP_MIN,
  venueDayKey,
  venuePayAllowed,
  type PayChoice,
  type ServerStatus,
} from '../src/lib/rules';

/** The demo account keeps at most this many upcoming bookings; older ones are tidied away. */
export const DEMO_UPCOMING_CAP = 12;
const METHODS: PayChoice[] = ['visa', 'mc', 'venue', 'paypal'];

export type BookingRow = {
  id: string;
  ref: string;
  business_id: string;
  staff_id: string;
  user_id: string | null;
  service_ids: string[];
  start_at: Date;
  minutes: number;
  total: number;
  paid: number;
  method: PayChoice;
  paypal_order_id: string | null;
  paypal_usd: string | null;
  paypal_checked: boolean;
  status: ServerStatus;
  refunded: number;
  created_at: Date;
};

/** A booking as the app sees it. */
export function bookingOut(r: BookingRow) {
  return {
    id: r.id,
    ref: r.ref,
    businessId: r.business_id,
    serviceIds: r.service_ids,
    staffId: r.staff_id,
    start: new Date(r.start_at).toISOString(),
    minutes: r.minutes,
    total: r.total,
    paid: r.paid,
    method: r.method,
    ...(r.paypal_order_id
      ? { paypal: { orderId: r.paypal_order_id, usd: Number(r.paypal_usd), checked: r.paypal_checked } }
      : {}),
    status: r.status,
    refunded: r.refunded,
    createdAt: new Date(r.created_at).getTime(),
  };
}

const newId = () => 'b-' + randomBytes(8).toString('hex');
const newRef = () => 'SB-' + randomBytes(4).toString('hex').toUpperCase().slice(0, 6);

/** Reads and checks a start time: on the 15-minute grid, not in the past, within the booking horizon. */
export function parseStart(raw: unknown, now = Date.now()) {
  const ms = typeof raw === 'string' ? Date.parse(raw) : NaN;
  if (!Number.isFinite(ms)) throw new HttpError(400, 'invalid', 'Pick a time first.');
  if (ms % (SLOT_STEP_MIN * 60000) !== 0) throw new HttpError(400, 'invalid', 'That time is not on the booking grid.');
  if (ms < now) throw new HttpError(409, 'slot_taken', 'That time has already passed. Pick another.');
  if (ms > now + BOOKING_HORIZON_DAYS * 86400000) {
    throw new HttpError(400, 'invalid', `Bookings open ${BOOKING_HORIZON_DAYS} days ahead.`);
  }
  return ms;
}

/** Holds the venue's booking lock for this transaction, so two people can't take the same time at once. */
export const lockVenue = (c: pg.PoolClient, venueId: string) =>
  c.query("SELECT pg_advisory_xact_lock(hashtext('sable:' || $1))", [venueId]);

/** Finds the free slot at `start` (with a staff member) or throws "just taken" with that day's fresh times. */
async function takeSlot(
  c: pg.PoolClient,
  v: Venue,
  input: { start: number; minutes: number; staff: unknown; prefer?: unknown; ignoreId?: string },
) {
  const staffIds = staffChoice(v, input.staff);
  const day = venueDayKey(input.start, v.utcOffsetMin);
  const slots = (
    await freeSlotsByDay(c, v, { days: [day], minutes: input.minutes, staffIds, ignoreId: input.ignoreId })
  )[day];
  const slot = slots.find((s) => s.start === input.start);
  if (!slot) {
    throw new HttpError(409, 'slot_taken', 'Someone just took that time. Here are the times still free that day.', {
      day,
      slots: slotsOut(slots),
    });
  }
  return typeof input.prefer === 'string' && slot.staffIds.includes(input.prefer) ? input.prefer : slot.staffIds[0];
}

/** Turns database guard errors into clear answers. */
function guardError(e: unknown): never {
  const err = e as { code?: string; constraint?: string };
  if (err.code === '23P01') throw new HttpError(409, 'slot_taken', 'Someone just took that time. Pick another.');
  if (err.code === '23505' && err.constraint?.includes('paypal')) {
    throw new HttpError(409, 'paypal_used', 'That PayPal payment already paid for another booking.');
  }
  throw e;
}

/** Checks the PayPal sandbox payment with PayPal before the booking transaction starts. */
export async function checkPaypal(body: Record<string, unknown>, due: number, verify = verifyPaypalOrder) {
  const p = (body.paypal ?? {}) as Record<string, unknown>;
  if (!isOrderId(p.orderId) || !isRef(p.ref)) throw new HttpError(400, 'invalid', 'The PayPal payment is missing.');
  if (due <= 0) throw new HttpError(400, 'invalid', 'Nothing is due now, so PayPal is not needed.');
  const usd = usdFromJmd(due);
  const check: PaypalCheck = await verify(p.orderId, usd, p.ref);
  if (!check.ok) {
    throw new HttpError(
      402,
      'paypal_rejected',
      `PayPal didn't confirm this payment (${check.reason}). Nothing was booked.`,
    );
  }
  return { orderId: p.orderId, usd, checked: check.status === 'verified' };
}

/** Prices a new booking from the server's own catalogue. */
export function quote(v: Venue, body: Record<string, unknown>) {
  const { serviceIds, minutes, price } = priceServices(v, body.serviceIds);
  const method = METHODS.find((m) => m === body.method);
  if (!method) throw new HttpError(400, 'invalid', 'Pick how to pay.');
  if (method === 'venue' && !venuePayAllowed(v.depositPct)) {
    throw new HttpError(
      400,
      'invalid',
      `${v.name} takes a ${v.depositPct}% deposit, so it can't all be paid at the venue.`,
    );
  }
  const due = amountDue({ price, depositPct: v.depositPct, method, payFull: body.payFull === true });
  return { serviceIds, minutes, price, method, due };
}

/** POST /api/bookings: books a free time for the signed-in user. */
export async function createBooking(
  c: pg.PoolClient,
  user: User,
  body: Record<string, unknown>,
  paypal: { orderId: string; usd: number; checked: boolean } | null,
) {
  const v = await loadVenue(c, body.businessId);
  const q = quote(v, body);
  if (q.method === 'paypal' && !paypal) throw new HttpError(400, 'invalid', 'The PayPal payment is missing.');
  const start = parseStart(body.start);
  await lockVenue(c, v.id);
  const staffId = await takeSlot(c, v, { start, minutes: q.minutes, staff: body.staffId, prefer: body.preferStaff });
  if (user.isDemo) await tidyDemo(c, user.id);
  try {
    const { rows } = await c.query<BookingRow>(
      `INSERT INTO bookings (id, ref, business_id, staff_id, user_id, kind, customer_name, service_ids, start_at, end_at,
         minutes, total, paid, method, paypal_order_id, paypal_usd, paypal_checked)
       VALUES ($1,$2,$3,$4,$5,'booking',$6,$7,to_timestamp($8 / 1000.0),to_timestamp($9 / 1000.0),$10,$11,$12,$13,$14,$15,$16)
       RETURNING *`,
      [
        newId(),
        newRef(),
        v.id,
        staffId,
        user.id,
        user.name,
        q.serviceIds,
        start,
        start + q.minutes * 60000,
        q.minutes,
        q.price,
        q.due,
        q.method,
        paypal?.orderId ?? null,
        paypal?.usd ?? null,
        paypal?.checked ?? false,
      ],
    );
    return bookingOut(rows[0]);
  } catch (e) {
    guardError(e);
  }
}

/** Keeps the shared demo account small: only its newest upcoming bookings stay. */
async function tidyDemo(c: Db, userId: string) {
  await c.query(
    `UPDATE bookings SET status = 'cancelled', updated_at = now() WHERE id IN (
       SELECT id FROM bookings WHERE user_id = $1 AND status = 'booked' AND start_at > now()
       ORDER BY created_at DESC OFFSET $2)`,
    [userId, DEMO_UPCOMING_CAP - 1],
  );
  await c.query(
    `DELETE FROM bookings WHERE id IN (SELECT id FROM bookings WHERE user_id = $1 ORDER BY created_at DESC OFFSET 40)`,
    [userId],
  );
}

/** GET /api/bookings: the signed-in user's bookings, newest visit first, in pages. */
export async function listBookings(c: Db, user: User, opts: { limit?: unknown; before?: unknown }) {
  const limit = Math.max(1, Math.min(100, Number.parseInt(String(opts.limit ?? '50'), 10) || 50));
  const before = typeof opts.before === 'string' && opts.before.includes('|') ? opts.before.split('|') : null;
  const beforeMs = before ? Date.parse(before[0]) : NaN;
  const { rows } = await c.query<BookingRow>(
    `SELECT * FROM bookings WHERE user_id = $1 AND kind = 'booking'
       AND ($2::timestamptz IS NULL OR (start_at, id) < ($2::timestamptz, $3::text))
     ORDER BY start_at DESC, id DESC LIMIT $4`,
    [user.id, Number.isFinite(beforeMs) ? new Date(beforeMs).toISOString() : null, before?.[1] ?? '', limit + 1],
  );
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    bookings: page.map(bookingOut),
    next: rows.length > limit && last ? `${new Date(last.start_at).toISOString()}|${last.id}` : null,
  };
}

/** One of the user's own bookings, locked for an update. Someone else's booking reads as not found. */
async function ownBooking(c: pg.PoolClient, user: User, id: unknown) {
  const { rows } = await c.query<BookingRow>(
    "SELECT * FROM bookings WHERE id = $1 AND user_id = $2 AND kind = 'booking' FOR UPDATE",
    [str(id).slice(0, 60), user.id],
  );
  if (!rows[0]) throw new HttpError(404, 'not_found', 'That booking is not on your account.');
  return rows[0];
}

/** PATCH /api/bookings?id= with { action: 'reschedule', start, staffId }. Payment moves with the booking. */
export async function rescheduleBooking(c: pg.PoolClient, user: User, id: unknown, body: Record<string, unknown>) {
  const b = await ownBooking(c, user, id);
  const blocked = changeBlocked('reschedule', { startMs: new Date(b.start_at).getTime(), status: b.status });
  if (blocked) throw new HttpError(409, 'too_late', blocked);
  const v = await loadVenue(c, b.business_id);
  const start = parseStart(body.start);
  await lockVenue(c, v.id);
  const staffId = await takeSlot(c, v, {
    start,
    minutes: b.minutes,
    staff: body.staffId ?? 'any',
    prefer: body.preferStaff ?? b.staff_id,
    ignoreId: b.id,
  });
  try {
    const { rows } = await c.query<BookingRow>(
      `UPDATE bookings SET start_at = to_timestamp($2 / 1000.0), end_at = to_timestamp($3 / 1000.0), staff_id = $4,
         updated_at = now() WHERE id = $1 RETURNING *`,
      [b.id, start, start + b.minutes * 60000, staffId],
    );
    return bookingOut(rows[0]);
  } catch (e) {
    guardError(e);
  }
}

/** PATCH /api/bookings?id= with { action: 'cancel' }: refunds in full outside the free-cancellation window. */
export async function cancelBooking(c: pg.PoolClient, user: User, id: unknown) {
  const b = await ownBooking(c, user, id);
  const startMs = new Date(b.start_at).getTime();
  const blocked = changeBlocked('cancel', { startMs, status: b.status });
  if (blocked) throw new HttpError(409, 'too_late', blocked);
  const v = await loadVenue(c, b.business_id);
  const refund = refundFor({ paid: b.paid, startMs, freeCancelHours: v.freeCancelHours });
  const { rows } = await c.query<BookingRow>(
    "UPDATE bookings SET status = 'cancelled', refunded = $2, updated_at = now() WHERE id = $1 RETURNING *",
    [b.id, refund],
  );
  return { booking: bookingOut(rows[0]), refund };
}
