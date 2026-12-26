import type { Business } from './data';

export const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);
export const timeLabel = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const dateLabel = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export const longDate = (d: Date) =>
  d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
export const duration = (m: number) =>
  m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;

/** Small deterministic hash so the "already booked by other customers" slots stay put between renders. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

export type Busy = { staffId: string; start: number; end: number };

/** Other customers' bookings: roughly 35–55% of each staff member's half-hours are taken. */
function othersBusy(b: Business, day: Date): Busy[] {
  const out: Busy[] = [];
  const key = dayKey(day);
  for (const s of b.staff) {
    let t = b.open * 60;
    while (t < b.close * 60) {
      const r = hash(`${b.id}|${s.id}|${key}|${t}`);
      if (r < 0.32) {
        const len = r < 0.12 ? 90 : r < 0.22 ? 60 : 30;
        const start = new Date(day);
        start.setHours(0, t, 0, 0);
        out.push({ staffId: s.id, start: start.getTime(), end: start.getTime() + len * 60000 });
        t += len;
      } else t += 30;
    }
  }
  return out;
}

export type Slot = { start: Date; staffIds: string[] };

/**
 * Free start times on `day` for a visit of `minutes`, every 15 minutes, for one staff member or anyone.
 * `mine` are the user's own bookings (they block the staff member too). `ignoreId` lets a reschedule ignore itself.
 */
export function freeSlots(
  b: Business,
  day: Date,
  minutes: number,
  staffId: string | 'any',
  mine: (Busy & { id: string })[],
  ignoreId?: string,
): Slot[] {
  if (b.closedDays.includes(day.getDay())) return [];
  const busy = [...othersBusy(b, day), ...mine.filter((m) => m.id !== ignoreId)];
  const staff = staffId === 'any' ? b.staff.map((s) => s.id) : [staffId];
  const now = Date.now() + 30 * 60000; // leave half an hour to get there
  const out: Slot[] = [];
  for (let t = b.open * 60; t + minutes <= b.close * 60; t += 15) {
    const start = new Date(day);
    start.setHours(0, t, 0, 0);
    const s = start.getTime();
    if (s < now) continue;
    const e = s + minutes * 60000;
    const free = staff.filter((id) => !busy.some((x) => x.staffId === id && x.start < e && x.end > s));
    if (free.length) out.push({ start, staffIds: free });
  }
  return out;
}

export function isOpenNow(b: Business, now = new Date()) {
  const h = now.getHours() + now.getMinutes() / 60;
  return !b.closedDays.includes(now.getDay()) && h >= b.open && h < b.close;
}

/** First free slot in the next week, for the "next free" chip on cards. */
export function nextFree(b: Business, minutes: number, mine: (Busy & { id: string })[]) {
  for (let i = 0; i < 7; i++) {
    const d = addDays(startOfDay(new Date()), i);
    const s = freeSlots(b, d, minutes, 'any', mine);
    if (s.length) return s[0].start;
  }
  return null;
}

export function relDay(d: Date) {
  const today = startOfDay(new Date());
  const diff = Math.round((startOfDay(d).getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return dateLabel(d);
}
