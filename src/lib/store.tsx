import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addToCalendar, removeFromCalendar } from './calendar';
import { byId, type Business, type Service } from './data';
import { cancelReminders, scheduleReminders } from './reminders';
import { addDays, timeLabel, type Busy } from './slots';

export type PayMethod = 'visa' | 'mc' | 'venue' | 'paypal';
/** A PayPal (test sandbox) payment. checked: PayPal confirmed it to the server. */
export type PaypalPayment = { orderId: string; usd: number; checked: boolean };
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
  status: 'upcoming' | 'cancelled';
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
type Settings = { name: string; leads: number[]; autoCalendar: boolean };
type Saved = { bookings: Booking[]; settings: Settings; favorites: string[] };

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

const KEY = 'sable:v1';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const refCode = () => 'SB-' + Math.random().toString(36).slice(2, 6).toUpperCase();

export const servicesOf = (b: Business, ids: string[]) =>
  ids.map((id) => b.services.find((s) => s.id === id)).filter(Boolean) as Service[];
export const totals = (b: Business, ids: string[]) => {
  const s = servicesOf(b, ids);
  return { minutes: s.reduce((a, x) => a + x.minutes, 0), price: s.reduce((a, x) => a + x.price, 0) };
};

function seed(): Saved {
  const at = (days: number, h: number, m = 0) => {
    const d = addDays(new Date(), days);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  return {
    settings: { name: 'Alex', leads: [1440, 120], autoCalendar: false },
    favorites: ['halcyon', 'driftwood'],
    bookings: [
      {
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
        status: 'upcoming',
        reminderIds: [],
        createdAt: Date.now() - 86400000,
      },
      {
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
        status: 'upcoming',
        reminderIds: [],
        createdAt: Date.now() - 20 * 86400000,
      },
      {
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
        status: 'upcoming',
        reminderIds: [],
        createdAt: Date.now() - 40 * 86400000,
      },
    ],
  };
}

type Store = {
  ready: boolean;
  bookings: Booking[];
  settings: Settings;
  favorites: string[];
  draft: Draft | null;
  toast: string;
  setDraft: (d: Draft | null) => void;
  busyFor: (businessId: string) => (Busy & { id: string })[];
  /** Books the draft (or `opts.draft`, for a phone coming back from PayPal). */
  confirm: (method: PayMethod, payFull: boolean, opts?: { paypal?: PaypalPayment; draft?: Draft }) => Promise<Booking>;
  cancel: (id: string) => Promise<{ refund: number }>;
  addCalendar: (id: string) => Promise<string | null>;
  toggleFavorite: (id: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  reset: () => Promise<void>;
  say: (t: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Saved>(seed);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState('');
  const ref = useRef(saved);
  ref.current = saved;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) {
        try {
          setSaved(JSON.parse(raw));
        } catch {
          /* keep seed */
        }
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
  }, [saved, ready]);

  const say = useCallback((t: string) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);

  const busyFor = useCallback(
    (businessId: string) =>
      ref.current.bookings
        .filter((b) => b.businessId === businessId && b.status === 'upcoming')
        .map((b) => ({
          id: b.id,
          staffId: b.staffId,
          start: new Date(b.start).getTime(),
          end: new Date(b.start).getTime() + b.minutes * 60000,
        })),
    [],
  );

  const confirm = useCallback(
    async (method: PayMethod, payFull: boolean, opts: { paypal?: PaypalPayment; draft?: Draft } = {}) => {
      const d = opts.draft || draft;
      if (!d?.start) throw new Error('Pick a time first');
      const paypal = opts.paypal;
      if (paypal && paypalUsed(ref.current.bookings, paypal.orderId)) {
        throw new Error('That PayPal payment was already used.');
      }
      const biz = byId(d.businessId)!;
      const { minutes, price } = totals(biz, d.serviceIds);
      const staffId = d.staffId === 'any' ? d.slotStaff?.[0] || biz.staff[0].id : d.staffId;
      const start = new Date(d.start);
      const old = d.rescheduleId ? ref.current.bookings.find((b) => b.id === d.rescheduleId) : undefined;
      const due = method === 'venue' ? 0 : payFull ? price : Math.round((price * biz.depositPct) / 100);
      const staffName = biz.staff.find((s) => s.id === staffId)?.name || '';
      const names = servicesOf(biz, d.serviceIds)
        .map((s) => s.name)
        .join(' + ');

      if (old) {
        await cancelReminders(old.reminderIds);
        await removeFromCalendar(old.calendarId);
      }
      const reminderIds = await scheduleReminders({
        start,
        title: `${biz.name} at ${timeLabel(start)}`,
        body: `${names} with ${staffName}`,
        leads: ref.current.settings.leads,
      });

      const booking: Booking = old
        ? {
            ...old,
            serviceIds: d.serviceIds,
            staffId,
            start: start.toISOString(),
            minutes,
            total: price,
            reminderIds,
            calendarId: undefined,
          }
        : {
            id: 'b-' + uid(),
            ref: refCode(),
            businessId: biz.id,
            serviceIds: d.serviceIds,
            staffId,
            start: start.toISOString(),
            minutes,
            total: price,
            paid: due,
            method,
            ...(paypal ? { paypal } : {}),
            status: 'upcoming',
            reminderIds,
            createdAt: Date.now(),
          };

      if (ref.current.settings.autoCalendar) {
        booking.calendarId =
          (await addToCalendar({
            title: `${names} · ${biz.name}`,
            start,
            end: new Date(start.getTime() + minutes * 60000),
            location: biz.address,
            notes: `With ${staffName}. Ref ${booking.ref}.`,
          }).catch(() => null)) || undefined;
      }
      setSaved((cur) => ({
        ...cur,
        bookings: old ? cur.bookings.map((b) => (b.id === old.id ? booking : b)) : [booking, ...cur.bookings],
      }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDraft(null);
      return booking;
    },
    [draft],
  );

  const cancel = useCallback(async (id: string) => {
    const b = ref.current.bookings.find((x) => x.id === id);
    if (!b) return { refund: 0 };
    const biz = byId(b.businessId)!;
    const hoursLeft = (new Date(b.start).getTime() - Date.now()) / 3600000;
    const refund = hoursLeft >= biz.freeCancelHours ? b.paid : 0;
    await cancelReminders(b.reminderIds);
    await removeFromCalendar(b.calendarId);
    setSaved((cur) => ({
      ...cur,
      bookings: cur.bookings.map((x) =>
        x.id === id ? { ...x, status: 'cancelled', reminderIds: [], calendarId: undefined, refunded: refund } : x,
      ),
    }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    return { refund };
  }, []);

  const addCalendar = useCallback(async (id: string) => {
    const b = ref.current.bookings.find((x) => x.id === id);
    if (!b) return null;
    const biz = byId(b.businessId)!;
    const start = new Date(b.start);
    const names = servicesOf(biz, b.serviceIds)
      .map((s) => s.name)
      .join(' + ');
    const staffName = biz.staff.find((s) => s.id === b.staffId)?.name || '';
    const calId = await addToCalendar({
      title: `${names} · ${biz.name}`,
      start,
      end: new Date(start.getTime() + b.minutes * 60000),
      location: biz.address,
      notes: `With ${staffName}. Ref ${b.ref}.`,
    });
    if (calId)
      setSaved((cur) => ({
        ...cur,
        bookings: cur.bookings.map((x) => (x.id === id ? { ...x, calendarId: calId } : x)),
      }));
    return calId;
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSaved((cur) => ({
      ...cur,
      favorites: cur.favorites.includes(id) ? cur.favorites.filter((f) => f !== id) : [...cur.favorites, id],
    }));
  }, []);

  const updateSettings = useCallback(
    (s: Partial<Settings>) => setSaved((cur) => ({ ...cur, settings: { ...cur.settings, ...s } })),
    [],
  );

  const reset = useCallback(async () => {
    await Promise.all(ref.current.bookings.map((b) => cancelReminders(b.reminderIds)));
    setSaved(seed());
    setDraft(null);
    say('Demo data reset');
  }, [say]);

  const value = useMemo<Store>(
    () => ({
      ready,
      bookings: saved.bookings,
      settings: saved.settings,
      favorites: saved.favorites,
      draft,
      toast,
      setDraft,
      busyFor,
      confirm,
      cancel,
      addCalendar,
      toggleFavorite,
      updateSettings,
      reset,
      say,
    }),
    [ready, saved, draft, toast, busyFor, confirm, cancel, addCalendar, toggleFavorite, updateSettings, reset, say],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBooking() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBooking outside provider');
  return v;
}

export const isPast = (b: Booking) => new Date(b.start).getTime() + b.minutes * 60000 < Date.now();
