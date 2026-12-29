// What stays on the phone whichever way a booking was made: local reminders and the calendar event.
import { addToCalendar, removeFromCalendar } from './calendar';
import { byId } from './data';
import { servicesOf, type Booking } from './bookingModel';
import { cancelReminders, scheduleReminders } from './reminders';
import { timeLabel } from './slots';

export type PhoneExtras = { reminderIds: string[]; calendarId?: string };

/** Calendar event details for a booking. */
export function calendarEvent(b: Pick<Booking, 'businessId' | 'serviceIds' | 'staffId' | 'start' | 'minutes' | 'ref'>) {
  const biz = byId(b.businessId);
  const start = new Date(b.start);
  const names = biz
    ? servicesOf(biz, b.serviceIds)
        .map((s) => s.name)
        .join(' + ')
    : 'Appointment';
  const staffName = biz?.staff.find((s) => s.id === b.staffId)?.name || '';
  return {
    title: `${names} · ${biz?.name ?? 'Sable'}`,
    start,
    end: new Date(start.getTime() + b.minutes * 60000),
    location: biz?.address ?? '',
    notes: `With ${staffName}. Ref ${b.ref}.`,
  };
}

/** Removes a booking's reminders and calendar event (cancelled, moved or signed out). */
export async function clearExtras(x: PhoneExtras | undefined) {
  if (!x) return;
  await cancelReminders(x.reminderIds);
  await removeFromCalendar(x.calendarId);
}

/** Schedules reminders (and, if switched on, a calendar event) for a new or moved booking. */
export async function addExtras(
  b: Pick<Booking, 'businessId' | 'serviceIds' | 'staffId' | 'start' | 'minutes' | 'ref'>,
  opts: { leads: number[]; autoCalendar: boolean },
): Promise<PhoneExtras> {
  const biz = byId(b.businessId);
  const start = new Date(b.start);
  const ev = calendarEvent(b);
  const staffName = biz?.staff.find((s) => s.id === b.staffId)?.name || '';
  const reminderIds = await scheduleReminders({
    start,
    title: `${biz?.name ?? 'Sable'} at ${timeLabel(start)}`,
    body: `${ev.title.split(' · ')[0]} with ${staffName}`,
    leads: opts.leads,
  });
  const calendarId = opts.autoCalendar ? (await addToCalendar(ev).catch(() => null)) || undefined : undefined;
  return { reminderIds, ...(calendarId ? { calendarId } : {}) };
}
