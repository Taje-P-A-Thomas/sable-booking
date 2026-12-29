// Booking rules shared by the app and its server (api/ functions), so both sides agree on
// what a visit costs, which times are free and when a booking can still be moved or cancelled.
// Pure functions only: no React Native, no database.

/** Start times are offered every 15 minutes. */
export const SLOT_STEP_MIN = 15;
/** A visit can't start in the next 30 minutes (time to get there). */
export const LEAD_MIN = 30;
/** Bookings can't be moved or cancelled in the app in the last 2 hours before they start. */
export const CHANGE_CUTOFF_HOURS = 2;
/** Every sample venue is in Kingston, Jamaica: UTC-5 all year (no daylight saving). */
export const VENUE_UTC_OFFSET_MIN = -300;
/** How far ahead a booking can be made. */
export const BOOKING_HORIZON_DAYS = 60;

export type PayChoice = 'visa' | 'mc' | 'venue' | 'paypal';
export type ServerStatus = 'booked' | 'cancelled' | 'arrived' | 'no_show';

/** What is charged now: nothing at the venue, the deposit, or the full price. */
export function amountDue(input: { price: number; depositPct: number; method: PayChoice; payFull: boolean }) {
  if (input.method === 'venue') return 0;
  if (input.depositPct <= 0 || input.payFull) return input.price;
  return Math.round((input.price * input.depositPct) / 100);
}

/** Paying at the venue is only offered where the place takes no deposit. */
export const venuePayAllowed = (depositPct: number) => depositPct <= 0;

/** What comes back on a cancellation: everything paid when outside the free-cancellation window, else nothing. */
export function refundFor(input: { paid: number; startMs: number; freeCancelHours: number; now?: number }) {
  const hoursLeft = (input.startMs - (input.now ?? Date.now())) / 3600000;
  return hoursLeft >= input.freeCancelHours ? input.paid : 0;
}

/**
 * Why a booking can't be moved or cancelled now, or null when it can.
 * Only booked visits that start more than CHANGE_CUTOFF_HOURS from now can change in the app.
 */
export function changeBlocked(
  action: 'reschedule' | 'cancel',
  input: { startMs: number; status: ServerStatus | 'upcoming'; now?: number },
): string | null {
  const now = input.now ?? Date.now();
  if (input.status === 'cancelled') return 'This booking is already cancelled.';
  if (input.status === 'arrived' || input.status === 'no_show') return 'This visit is already marked by the venue.';
  if (input.startMs <= now) return 'This visit has already started.';
  if (input.startMs - now < CHANGE_CUTOFF_HOURS * 3600000) {
    const verb = action === 'reschedule' ? 'moved' : 'cancelled';
    return `Bookings can't be ${verb} in the app in the last ${CHANGE_CUTOFF_HOURS} hours. Call the venue instead.`;
  }
  return null;
}

/** "2026-12-29" style day keys. */
export const isDayKey = (raw: unknown): raw is string =>
  typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`));

/** The UTC time of midnight at the venue on `day`. */
export function venueDayStart(day: string, offsetMin = VENUE_UTC_OFFSET_MIN) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) - offsetMin * 60000;
}

/** The venue's own day key for a moment in time. */
export function venueDayKey(ms: number, offsetMin = VENUE_UTC_OFFSET_MIN) {
  return new Date(ms + offsetMin * 60000).toISOString().slice(0, 10);
}

/** Day of the week at the venue (0 = Sunday). */
export const venueWeekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** Adds days to a day key. */
export function shiftDay(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type BusySpan = { staffId: string; start: number; end: number };
export type FreeSlot = { start: number; staffIds: string[] };

/**
 * Free start times for a visit of `minutes`: inside opening hours, at least LEAD_MIN from now,
 * and for each start the staff members with nothing else booked or blocked during the visit.
 */
export function computeSlots(input: {
  dayStart: number;
  openMin: number;
  closeMin: number;
  minutes: number;
  staffIds: string[];
  busy: BusySpan[];
  now?: number;
}): FreeSlot[] {
  const earliest = (input.now ?? Date.now()) + LEAD_MIN * 60000;
  const out: FreeSlot[] = [];
  if (input.minutes <= 0) return out;
  for (let t = input.openMin; t + input.minutes <= input.closeMin; t += SLOT_STEP_MIN) {
    const start = input.dayStart + t * 60000;
    if (start < earliest) continue;
    const end = start + input.minutes * 60000;
    const free = input.staffIds.filter(
      (id) => !input.busy.some((x) => x.staffId === id && x.start < end && x.end > start),
    );
    if (free.length) out.push({ start, staffIds: free });
  }
  return out;
}
