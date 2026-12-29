// Vercel function: /api/bookings (signed in)
// GET ?limit=&before=: this account's bookings, newest visit first, in pages.
// POST: book a time. The server prices it, checks the time is still free and, for PayPal (sandbox),
//       asks PayPal itself whether the deposit was paid. 409 "slot_taken" comes with that day's fresh times.
// PATCH ?id=: { action: 'reschedule', start, staffId } or { action: 'cancel' }.
import { requireUser } from '../server/auth';
import { cancelBooking, checkPaypal, createBooking, listBookings, quote, rescheduleBooking } from '../server/bookings';
import { loadVenue } from '../server/catalog';
import { db, tx } from '../server/db';
import { handle, HttpError, param, preflight, readBody, reply } from '../server/http';

export const OPTIONS = preflight;

export function GET(request: Request) {
  return handle(async () => {
    const pool = await db();
    const user = await requireUser(pool, request);
    return reply({
      ok: true,
      ...(await listBookings(pool, user, { limit: param(request, 'limit'), before: param(request, 'before') })),
    });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const pool = await db();
    const user = await requireUser(pool, request);
    let paypal = null;
    if (body.method === 'paypal') {
      // PayPal is asked before the booking transaction, so no lock is held while it answers.
      const { due } = quote(await loadVenue(pool, body.businessId), body);
      paypal = await checkPaypal(body, due);
    }
    const booking = await tx((c) => createBooking(c, user, body, paypal));
    return reply({ ok: true, booking }, 201);
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const pool = await db();
    const user = await requireUser(pool, request);
    const id = param(request, 'id');
    if (body.action === 'reschedule') {
      return reply({ ok: true, booking: await tx((c) => rescheduleBooking(c, user, id, body)) });
    }
    if (body.action === 'cancel') return reply({ ok: true, ...(await tx((c) => cancelBooking(c, user, id))) });
    throw new HttpError(400, 'invalid', 'Unknown booking action.');
  });
}
