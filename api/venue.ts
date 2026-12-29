// Vercel function: /api/venue (venue owners only)
// GET ?day=YYYY-MM-DD: that day's bookings and blocks at the owner's venue, with totals.
// POST { action: 'mark', id, status } | { action: 'block', day, staffId, startMin, minutes, note } | { action: 'unblock', id }.
import { requireUser } from '../server/auth';
import { db, tx } from '../server/db';
import { handle, HttpError, param, preflight, readBody, reply } from '../server/http';
import { blockTime, markVisit, ownerVenueId, unblockTime, venueDay } from '../server/venue';

export const OPTIONS = preflight;

export function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(await db(), request);
    ownerVenueId(user);
    return reply({ ok: true, ...(await tx((c) => venueDay(c, user, param(request, 'day')))) });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const user = await requireUser(await db(), request);
    ownerVenueId(user);
    switch (body.action) {
      case 'mark':
        return reply({ ok: true, ...(await tx((c) => markVisit(c, user, body))) });
      case 'block':
        return reply({ ok: true, ...(await tx((c) => blockTime(c, user, body))) }, 201);
      case 'unblock':
        return reply({ ok: true, ...(await tx((c) => unblockTime(c, user, body))) });
      default:
        throw new HttpError(400, 'invalid', 'Unknown venue action.');
    }
  });
}
