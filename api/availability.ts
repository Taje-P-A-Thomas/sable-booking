// Vercel function: GET /api/availability?business=&services=a,b&staff=any&from=YYYY-MM-DD&days=21&ignore=
// Free start times per day, worked out on the server from opening hours minus every live booking and block.
// `ignore` (a booking being moved) only counts when it belongs to the signed-in account.
import { currentUser } from '../server/auth';
import { dayRange, freeSlotsByDay, slotsOut, staffChoice } from '../server/availability';
import { loadVenue, priceServices } from '../server/catalog';
import { tx } from '../server/db';
import { handle, param, preflight, reply } from '../server/http';

export const OPTIONS = preflight;

export function GET(request: Request) {
  return handle(() =>
    tx(async (c) => {
      const v = await loadVenue(c, param(request, 'business'));
      const { minutes } = priceServices(v, (param(request, 'services') || '').split(',').filter(Boolean));
      const staffIds = staffChoice(v, param(request, 'staff'));
      const days = dayRange(param(request, 'from'), param(request, 'days'), v);
      let ignoreId: string | null = null;
      const ignore = param(request, 'ignore');
      if (ignore) {
        const user = await currentUser(c, request);
        const own = user
          ? await c.query('SELECT 1 FROM bookings WHERE id = $1 AND user_id = $2', [ignore.slice(0, 60), user.id])
          : null;
        if (own?.rowCount) ignoreId = ignore;
      }
      const byDay = await freeSlotsByDay(c, v, { days, minutes, staffIds, ignoreId });
      const out: Record<string, ReturnType<typeof slotsOut>> = {};
      for (const d of days) out[d] = slotsOut(byDay[d]);
      return reply({ ok: true, minutes, days: out });
    }),
  );
}
