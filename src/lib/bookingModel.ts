// What a booking looks like in the app, and the pure helpers around it. Shared by the on-device
// store and the server sync, so a booking reads the same wherever it came from.
import { byId, type Business, type Service } from './data';
import { amountDue, type ServerStatus } from './rules';
import { addDays } from './slots';

export type PayMethod = 'visa' | 'mc' | 'venue' | 'paypal';
/** A PayPal (test sandbox) payment. checked: PayPal confirmed it to the server. */
export type PaypalPayment = { orderId: string; usd: number; checked: boolean; ref?: string };
/** upcoming = booked; arrived and no_show are set by the venue. */
export type BookingStatus = 'upcoming' | 'cancelled' | 'arrived' | 'no_show';
export type Booking = {
  id: string;
  ref: string;
  businessId: string;
  serviceIds: string[];
  staffId: string;
  start: string; // ISO
  minutes: number;
  total: number;
  paid: number; // amount charged now (demo)
  method: PayMethod;
  paypal?: PaypalPayment;
  status: BookingStatus;
  reminderIds: string[];
  calendarId?: string;
  createdAt: number;
  refunded?: number;
};
export type Draft = {
  businessId: string;
  serviceIds: string[];
  staffId: string | 'any';
  start?: string;
  slotStaff?: string[];
  rescheduleId?: string;
};
export type Settings = { name: string; leads: number[]; autoCalendar: boolean };
export type Saved = { bookings: Booking[]; settings: Settings; favorites: string[] };

/** Each PayPal order id pays for one booking only. */
export const paypalUsed = (bookings: Booking[], orderId: string) => bookings.some((b) => b.paypal?.orderId === orderId);

/** How a booking was paid, in words ('' when nothing was paid in the app). */
export function paymentLabel(b: Pick<Booking, 'method' | 'paypal'>) {
  if (b.method === 'venue') return '';
  if (b.method === 'paypal') {
    return b.paypal?.checked ? 'PayPal sandbox, test, checked' : 'PayPal sandbox, test, not server-checked';
  }
  return b.method === 'visa' ? 'Visa 4242, demo' : 'Mastercard 5454, demo';
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const refCode = () => 'SB-' + Math.random().toString(36).slice(2, 6).toUpperCase();

export const servicesOf = (b: Business, ids: string[]) =>
  ids.map((id) => b.services.find((s) => s.id === id)).filter(Boolean) as Service[];
export const totals = (b: Business, ids: string[]) => {
  const s = servicesOf(b, ids);
  return { minutes: s.reduce((a, x) => a + x.minutes, 0), price: s.reduce((a, x) => a + x.price, 0) };
};

/** A booking made on the phone (offline mode), or `old` moved to the draft's new time. Payment moves with it. */
export function deviceBooking(
  d: Draft,
  o: { method: PayMethod; payFull: boolean; paypal?: PaypalPayment; old?: Booking },
): Omit<Booking, 'reminderIds'> {
  const biz = byId(d.businessId);
  if (!biz || !d.start) throw new Error('This booking is no longer available.');
  const { minutes, price } = totals(biz, d.serviceIds);
  const staffId = d.staffId === 'any' ? d.slotStaff?.[0] || biz.staff[0].id : d.staffId;
  const when = { serviceIds: d.serviceIds, staffId, start: d.start, minutes, total: price };
  if (o.old) return { ...o.old, ...when, calendarId: undefined };
  const p = o.paypal;
  return {
    id: 'b-' + uid(),
    ref: refCode(),
    businessId: biz.id,
    ...when,
    paid: amountDue({ price, depositPct: biz.depositPct, method: o.method, payFull: o.payFull }),
    method: o.method,
    ...(p ? { paypal: { orderId: p.orderId, usd: p.usd, checked: p.checked } } : {}),
    status: 'upcoming',
    createdAt: Date.now(),
  };
}

export const isPast = (b: Booking) => new Date(b.start).getTime() + b.minutes * 60000 < Date.now();
/** Still to come and not cancelled or marked by the venue. */
export const isUpcoming = (b: Booking) => b.status === 'upcoming' && !isPast(b);
/** A visit that happened (or was due and not cancelled). */
export const isVisit = (b: Booking) => b.status === 'arrived' || (b.status === 'upcoming' && isPast(b));
/** Shown in the Past list: cancelled, marked by the venue, or over. */
export const isHistory = (b: Booking) => b.status !== 'upcoming' || isPast(b);

/** A booking as the server sends it, in the app's own shape (reminders and calendar stay on the phone). */
export type ServerBooking = Omit<Booking, 'status' | 'reminderIds' | 'calendarId'> & { status: ServerStatus };
export function fromServer(b: ServerBooking, local?: { reminderIds: string[]; calendarId?: string }): Booking {
  return {
    ...b,
    status: b.status === 'booked' ? 'upcoming' : b.status,
    reminderIds: local?.reminderIds ?? [],
    ...(local?.calendarId ? { calendarId: local.calendarId } : {}),
  };
}

/** The sample data a fresh phone starts with in on-device mode. */
export function seed(): Saved {
  const at = (days: number, h: number, m = 0) => {
    const d = addDays(new Date(), days);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const base = { reminderIds: [] as string[], status: 'upcoming' as const };
  return {
    settings: { name: 'Alex', leads: [1440, 120], autoCalendar: false },
    favorites: ['halcyon', 'driftwood'],
    bookings: [
      {
        ...base,
        id: 'b-seed1',
        ref: 'SB-7Q2M',
        businessId: 'fade',
        serviceIds: ['fade', 'beard'],
        staffId: 'dre',
        start: at(3, 11, 30),
        minutes: 60,
        total: 3000,
        paid: 0,
        method: 'venue',
        createdAt: Date.now() - 86400000,
      },
      {
        ...base,
        id: 'b-seed2',
        ref: 'SB-K81D',
        businessId: 'driftwood',
        serviceIds: ['swed'],
        staffId: 'grace',
        start: at(-12, 15),
        minutes: 60,
        total: 9500,
        paid: 9500,
        method: 'visa',
        createdAt: Date.now() - 20 * 86400000,
      },
      {
        ...base,
        id: 'b-seed3',
        ref: 'SB-3HHV',
        businessId: 'halcyon',
        serviceIds: ['silk'],
        staffId: 'nia',
        start: at(-30, 10),
        minutes: 90,
        total: 6500,
        paid: 1625,
        method: 'mc',
        createdAt: Date.now() - 40 * 86400000,
      },
    ],
  };
}
