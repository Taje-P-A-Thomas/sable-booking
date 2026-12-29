import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, isOffline, serverUp, type Role, type Session } from './api';
import { addToCalendar } from './calendar';
import { byId } from './data';
import {
  deviceBooking,
  fromServer,
  paypalUsed,
  seed,
  type Booking,
  type Draft,
  type PayMethod,
  type PaypalPayment,
  type Saved,
  type ServerBooking,
  type Settings,
} from './bookingModel';
import { addExtras, calendarEvent, clearExtras, type PhoneExtras } from './phoneExtras';
import { changeBlocked, refundFor } from './rules';
import type { Busy } from './slots';

export * from './bookingModel';

/** live: bookings are kept on the server for the signed-in account. offline: kept on this phone. */
export type Mode = 'live' | 'offline';

const KEY = 'sable:v1';
const SESSION_KEY = 'sable:session';
const EXTRAS_KEY = 'sable:extras';

type ConfirmOpts = { paypal?: PaypalPayment; draft?: Draft };
type Store = {
  ready: boolean;
  mode: Mode;
  account: Session | null;
  /** First name to greet with. */
  displayName: string;
  bookings: Booking[];
  hasMore: boolean;
  settings: Settings;
  favorites: string[];
  draft: Draft | null;
  toast: string;
  setDraft: (d: Draft | null) => void;
  busyFor: (businessId: string) => (Busy & { id: string })[];
  /** Books the draft (or `opts.draft`, for a phone coming back from PayPal). */
  confirm: (method: PayMethod, payFull: boolean, opts?: ConfirmOpts) => Promise<Booking>;
  cancel: (id: string) => Promise<{ refund: number }>;
  addCalendar: (id: string) => Promise<string | null>;
  toggleFavorite: (id: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  reset: () => Promise<void>;
  say: (t: string) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  tryDemo: (as: Role) => Promise<void>;
  signOut: () => Promise<void>;
  /** Checks the server again and reloads this account's bookings. */
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Saved>(seed);
  const [mode, setMode] = useState<Mode>('offline');
  const [account, setAccount] = useState<Session | null>(null);
  const [remote, setRemote] = useState<ServerBooking[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [extras, setExtras] = useState<Record<string, PhoneExtras>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bookings = useMemo(
    () => (mode === 'live' ? (account ? remote.map((b) => fromServer(b, extras[b.id])) : []) : saved.bookings),
    [mode, account, remote, extras, saved.bookings],
  );
  const ref = useRef({ saved, bookings, account, mode, extras });
  ref.current = { saved, bookings, account, mode, extras };

  const say = useCallback((t: string) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);

  const loadRemote = useCallback(async (token: string) => {
    const page = await api.bookings(token);
    setRemote(page.bookings);
    setNext(page.next);
  }, []);

  /** Signed out on the server (token expired or revoked): forget it on the phone too. */
  const dropSession = useCallback(async () => {
    await Promise.all(Object.values(ref.current.extras).map(clearExtras));
    setExtras({});
    setAccount(null);
    setRemote([]);
    setNext(null);
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
  }, []);

  const connect = useCallback(async () => {
    const up = await serverUp();
    setMode(up ? 'live' : 'offline');
    if (!up) return;
    const token = await AsyncStorage.getItem(SESSION_KEY);
    if (!token) return;
    try {
      const { user } = await api.me(token);
      if (!user) return dropSession();
      setAccount({ token, user });
      await loadRemote(token);
    } catch (e) {
      if (isOffline(e)) setMode('offline');
    }
  }, [dropSession, loadRemote]);

  useEffect(() => {
    (async () => {
      const [raw, rawExtras] = await Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(EXTRAS_KEY)]);
      try {
        if (raw) setSaved(JSON.parse(raw) as Saved);
        if (rawExtras) setExtras(JSON.parse(rawExtras) as Record<string, PhoneExtras>);
      } catch {
        /* keep the sample data */
      }
      await connect().catch(() => setMode('offline'));
      setReady(true);
    })();
  }, [connect]);
  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
  }, [saved, ready]);
  useEffect(() => {
    if (ready) AsyncStorage.setItem(EXTRAS_KEY, JSON.stringify(extras)).catch(() => {});
  }, [extras, ready]);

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

  /** Runs a server call for the signed-in account; a lapsed session signs out on the phone too. */
  const withAccount = useCallback(
    async <T,>(fn: (token: string) => Promise<T>) => {
      const acc = ref.current.account;
      if (!acc) throw new ApiError(401, 'signed_out', 'Sign in to book. The demo account takes one tap.');
      try {
        return await fn(acc.token);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await dropSession();
        throw e;
      }
    },
    [dropSession],
  );

  const confirmLive = useCallback(
    async (d: Draft, method: PayMethod, payFull: boolean, paypal?: PaypalPayment) => {
      const prefer = d.staffId === 'any' ? d.slotStaff?.[0] : d.staffId;
      const start = d.start!;
      const { booking } = await withAccount((token) =>
        d.rescheduleId
          ? api.reschedule(token, d.rescheduleId, { start, staffId: d.staffId, preferStaff: prefer })
          : api.book(token, {
              businessId: d.businessId,
              serviceIds: d.serviceIds,
              staffId: d.staffId,
              preferStaff: prefer,
              start,
              method,
              payFull,
              ...(paypal ? { paypal: { orderId: paypal.orderId, ref: paypal.ref } } : {}),
            }),
      );
      if (d.rescheduleId) await clearExtras(ref.current.extras[d.rescheduleId]);
      const x = await addExtras(booking, ref.current.saved.settings);
      setExtras((cur) => ({ ...cur, [booking.id]: x }));
      setRemote((cur) => [booking, ...cur.filter((b) => b.id !== booking.id)]);
      return fromServer(booking, x);
    },
    [withAccount],
  );

  const confirmOnDevice = useCallback(async (d: Draft, method: PayMethod, payFull: boolean, paypal?: PaypalPayment) => {
    if (paypal && paypalUsed(ref.current.saved.bookings, paypal.orderId)) {
      throw new Error('That PayPal payment was already used.');
    }
    const old = d.rescheduleId ? ref.current.saved.bookings.find((b) => b.id === d.rescheduleId) : undefined;
    const base = deviceBooking(d, { method, payFull, paypal, old });
    if (old) await clearExtras(old);
    const booking: Booking = { ...base, ...(await addExtras(base, ref.current.saved.settings)) };
    setSaved((cur) => ({
      ...cur,
      bookings: old ? cur.bookings.map((b) => (b.id === old.id ? booking : b)) : [booking, ...cur.bookings],
    }));
    return booking;
  }, []);

  const confirm = useCallback(
    async (method: PayMethod, payFull: boolean, opts: ConfirmOpts = {}) => {
      const d = opts.draft || draft;
      if (!d?.start) throw new Error('Pick a time first');
      const booking =
        ref.current.mode === 'live'
          ? await confirmLive(d, method, payFull, opts.paypal)
          : await confirmOnDevice(d, method, payFull, opts.paypal);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDraft(null);
      return booking;
    },
    [draft, confirmLive, confirmOnDevice],
  );

  const cancel = useCallback(
    async (id: string) => {
      const b = ref.current.bookings.find((x) => x.id === id);
      if (!b) return { refund: 0 };
      const startMs = new Date(b.start).getTime();
      const blocked = changeBlocked('cancel', { startMs, status: b.status });
      if (blocked) throw new Error(blocked);
      let refund: number;
      if (ref.current.mode === 'live') {
        const out = await withAccount((token) => api.cancel(token, id));
        refund = out.refund;
        setRemote((cur) => cur.map((x) => (x.id === id ? out.booking : x)));
        setExtras((cur) => ({ ...cur, [id]: { reminderIds: [] } }));
      } else {
        const biz = byId(b.businessId)!;
        refund = refundFor({ paid: b.paid, startMs, freeCancelHours: biz.freeCancelHours });
        setSaved((cur) => ({
          ...cur,
          bookings: cur.bookings.map((x) =>
            x.id === id ? { ...x, status: 'cancelled', reminderIds: [], calendarId: undefined, refunded: refund } : x,
          ),
        }));
      }
      await clearExtras(b);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return { refund };
    },
    [withAccount],
  );

  const addCalendar = useCallback(async (id: string) => {
    const b = ref.current.bookings.find((x) => x.id === id);
    if (!b) return null;
    const calId = await addToCalendar(calendarEvent(b));
    if (!calId) return calId;
    if (ref.current.mode === 'live') {
      setExtras((cur) => ({ ...cur, [id]: { reminderIds: cur[id]?.reminderIds ?? [], calendarId: calId } }));
    } else {
      setSaved((cur) => ({
        ...cur,
        bookings: cur.bookings.map((x) => (x.id === id ? { ...x, calendarId: calId } : x)),
      }));
    }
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
    await Promise.all(ref.current.saved.bookings.map(clearExtras));
    setSaved(seed());
    setDraft(null);
    say('Demo data reset');
  }, [say]);

  const startSession = useCallback(
    async (s: Session) => {
      await AsyncStorage.setItem(SESSION_KEY, s.token);
      setAccount(s);
      await loadRemote(s.token).catch(() => {});
      say(`Signed in as ${s.user.name}`);
    },
    [loadRemote, say],
  );
  const signIn = useCallback(
    async (email: string, password: string) => startSession(await api.signIn(email, password)),
    [startSession],
  );
  const signUp = useCallback(
    async (name: string, email: string, password: string) => startSession(await api.signUp(name, email, password)),
    [startSession],
  );
  const tryDemo = useCallback(async (as: Role) => startSession(await api.demo(as)), [startSession]);
  const signOut = useCallback(async () => {
    const acc = ref.current.account;
    if (acc) await api.signOut(acc.token).catch(() => {});
    await dropSession();
    say('Signed out');
  }, [dropSession, say]);

  const refresh = useCallback(async () => {
    await connect().catch(() => setMode('offline'));
  }, [connect]);
  const loadMore = useCallback(async () => {
    if (!next) return;
    const page = await withAccount((token) => api.bookings(token, next));
    setRemote((cur) => [...cur, ...page.bookings.filter((b) => !cur.some((x) => x.id === b.id))]);
    setNext(page.next);
  }, [next, withAccount]);

  const displayName = account ? account.user.name.split(' ')[0] : mode === 'live' ? '' : saved.settings.name;

  const value = useMemo<Store>(
    () => ({
      ready,
      mode,
      account,
      displayName,
      bookings,
      hasMore: mode === 'live' && !!next,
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
      signIn,
      signUp,
      tryDemo,
      signOut,
      refresh,
      loadMore,
    }),
    [
      ready,
      mode,
      account,
      displayName,
      bookings,
      next,
      saved,
      draft,
      toast,
      busyFor,
      confirm,
      cancel,
      addCalendar,
      toggleFavorite,
      updateSettings,
      reset,
      say,
      signIn,
      signUp,
      tryDemo,
      signOut,
      refresh,
      loadMore,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBooking() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBooking outside provider');
  return v;
}
