import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';

export type CalEvent = { title: string; start: Date; end: Date; location: string; notes: string };

const icsDate = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

/** On web, download an .ics file that any calendar app can open. */
function downloadIcs(e: CalEvent) {
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sable concept//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now()}@sable.concept`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(e.start)}`,
    `DTEND:${icsDate(e.end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.location)}`,
    `DESCRIPTION:${esc(e.notes)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'appointment.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function writableCalendarId() {
  if (Platform.OS === 'ios') {
    const def = await Calendar.getDefaultCalendarAsync();
    return def.id;
  }
  const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const primary = cals.find((c) => c.isPrimary && c.allowsModifications) || cals.find((c) => c.allowsModifications);
  if (primary) return primary.id;
  return Calendar.createCalendarAsync({
    title: 'Sable',
    color: '#5B2A6E',
    entityType: Calendar.EntityTypes.EVENT,
    name: 'sable',
    ownerAccount: 'personal',
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
    source: { isLocalAccount: true, name: 'Sable', type: 'LOCAL' },
  });
}

/** Adds the appointment to the phone's calendar. Returns the event id, 'downloaded' on web, or null if not allowed. */
export async function addToCalendar(e: CalEvent): Promise<string | null> {
  if (Platform.OS === 'web') {
    downloadIcs(e);
    return 'downloaded';
  }
  const perm = await Calendar.requestCalendarPermissionsAsync();
  if (!perm.granted) return null;
  const calendarId = await writableCalendarId();
  return Calendar.createEventAsync(calendarId, {
    title: e.title,
    startDate: e.start,
    endDate: e.end,
    location: e.location,
    notes: e.notes,
    alarms: [{ relativeOffset: -60 }],
  });
}

export async function removeFromCalendar(id?: string) {
  if (!id || id === 'downloaded' || Platform.OS === 'web') return;
  await Calendar.deleteEventAsync(id).catch(() => {});
}
