// The app's side of the booking server (Vercel functions in api/, backed by Postgres).
// Web calls the same site; the phone apps call the live web preview. Every call has a timeout, and an
// unreachable server or a 503 (no database) reads as "offline" so the app can carry on on the device.
import { Platform } from 'react-native';
import type { ServerBooking } from './bookingModel';
import { WEB_PREVIEW_URL } from './paypal';
import type { ServerStatus } from './rules';

export const API_BASE = Platform.OS === 'web' ? '' : WEB_PREVIEW_URL;

export type Role = 'customer' | 'owner';
export type User = { id: string; email: string; name: string; role: Role; venueId: string | null; isDemo: boolean };
export type Session = { token: string; user: User };
export type LiveSlot = { start: string; staffIds: string[] };

/** A failed call. status 0 means the server couldn't be reached at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly data: { field?: string; slots?: LiveSlot[]; day?: string } = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The server can't help right now (unreachable, or no database): use on-device mode. */
export const isOffline = (e: unknown) =>
  e instanceof ApiError && (e.status === 0 || e.status === 503 || e.code === 'offline');

type Options = { method?: string; body?: unknown; token?: string | null; timeoutMs?: number };

export async function request<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(opts.timeoutMs ?? 12000) : undefined,
    });
  } catch {
    throw new ApiError(0, 'unreachable', "Can't reach Sable right now. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as
    ({ ok?: boolean; error?: string; message?: string; field?: string; slots?: LiveSlot[]; day?: string } & T) | null;
  if (!res.ok || !data || data.ok === false) {
    throw new ApiError(
      res.status,
      data?.error ?? (res.status === 404 ? 'offline' : 'server'),
      data?.message ?? 'Something went wrong. Try again.',
      { field: data?.field, slots: data?.slots, day: data?.day },
    );
  }
  return data;
}

/** Whether the booking server and its database are up. */
export async function serverUp() {
  try {
    await request('/api/catalog', { timeoutMs: 5000 });
    return true;
  } catch {
    return false;
  }
}

export const api = {
  me: (token: string) => request<{ user: User | null }>('/api/auth', { token }),
  signIn: (email: string, password: string) =>
    request<Session>('/api/auth', { method: 'POST', body: { action: 'signin', email, password } }),
  signUp: (name: string, email: string, password: string) =>
    request<Session>('/api/auth', { method: 'POST', body: { action: 'signup', name, email, password } }),
  demo: (as: Role) => request<Session>('/api/auth', { method: 'POST', body: { action: 'demo', as } }),
  signOut: (token: string) => request('/api/auth', { method: 'POST', token, body: { action: 'signout' } }),

  bookings: (token: string, before?: string | null) =>
    request<{ bookings: ServerBooking[]; next: string | null }>(
      `/api/bookings?limit=100${before ? `&before=${encodeURIComponent(before)}` : ''}`,
      { token },
    ),
  book: (token: string, body: Record<string, unknown>) =>
    request<{ booking: ServerBooking }>('/api/bookings', { method: 'POST', token, body, timeoutMs: 20000 }),
  reschedule: (token: string, id: string, body: { start: string; staffId: string; preferStaff?: string }) =>
    request<{ booking: ServerBooking }>(`/api/bookings?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: { action: 'reschedule', ...body },
    }),
  cancel: (token: string, id: string) =>
    request<{ booking: ServerBooking; refund: number }>(`/api/bookings?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: { action: 'cancel' },
    }),

  availability: (
    q: { business: string; services: string[]; from: string; days: number; ignore?: string },
    token?: string | null,
  ) =>
    request<{ days: Record<string, LiveSlot[]>; minutes: number }>(
      `/api/availability?${new URLSearchParams({
        business: q.business,
        services: q.services.join(','),
        staff: 'any',
        from: q.from,
        days: String(q.days),
        ...(q.ignore ? { ignore: q.ignore } : {}),
      }).toString()}`,
      { token },
    ),

  venueDay: (token: string, day: string) => request<VenueDay>(`/api/venue?day=${day}`, { token }),
  venue: (token: string, body: Record<string, unknown>) =>
    request<{ id: string; status?: ServerStatus }>('/api/venue', { method: 'POST', token, body }),
};

export type VenueItem = {
  id: string;
  ref: string;
  kind: 'booking' | 'block' | 'sample';
  staffId: string;
  customer: string;
  serviceIds: string[];
  start: string;
  minutes: number;
  total: number;
  paid: number;
  status: ServerStatus;
  note: string;
};
export type VenueDay = {
  venue: {
    id: string;
    name: string;
    staff: { id: string; name: string; role: string; color: string }[];
    services: { id: string; name: string }[];
  };
  day: string;
  hours: { open: number; close: number } | null;
  summary: { booked: number; arrived: number; noShow: number; expected: number };
  items: VenueItem[];
};
