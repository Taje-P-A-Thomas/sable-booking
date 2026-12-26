import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Local reminders before an appointment. The web preview has no system notifications, so it skips them. */

export const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let ready: Promise<boolean> | null = null;

export function ensurePermission() {
  if (!supported) return Promise.resolve(false);
  if (!ready) {
    ready = (async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('reminders', {
          name: 'Appointment reminders',
          importance: Notifications.AndroidImportance.HIGH,
        });
      }
      const cur = await Notifications.getPermissionsAsync();
      if (cur.granted) return true;
      const req = await Notifications.requestPermissionsAsync();
      return req.granted;
    })().catch(() => false);
  }
  return ready;
}

export const LEADS = [
  { minutes: 1440, label: '1 day before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 30, label: '30 minutes before' },
];

export function leadLabel(m: number) {
  return LEADS.find((l) => l.minutes === m)?.label || `${m} min before`;
}

/** Schedules one notification per lead time that is still in the future. Returns the ids so they can be cancelled. */
export async function scheduleReminders(opts: { start: Date; title: string; body: string; leads: number[] }) {
  if (!(await ensurePermission())) return [] as string[];
  const ids: string[] = [];
  for (const lead of opts.leads) {
    const when = new Date(opts.start.getTime() - lead * 60000);
    if (when.getTime() < Date.now() + 60000) continue;
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: opts.title, body: `${opts.body} · ${leadLabel(lead).replace(' before', ' to go')}` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminders' },
      });
      ids.push(id);
    } catch {
      // a failed reminder should never block the booking
    }
  }
  return ids;
}

export async function cancelReminders(ids: string[]) {
  if (!supported) return;
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}
