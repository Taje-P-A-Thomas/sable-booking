// Free times for the booking screen. Signed in to the live server, they come from the server
// (opening hours minus everyone's real bookings). Offline, or while the server can't answer, the
// app works them out on the phone as before and says so.
import { useCallback, useEffect, useState } from 'react';
import { api, type LiveSlot } from './api';
import type { Business } from './data';
import { dayKey, freeSlots, type Busy, type Slot } from './slots';

export type AvailabilitySource = 'device' | 'loading' | 'live' | 'estimate';

export function useAvailability(input: {
  live: boolean;
  token: string | null;
  business: Business;
  serviceIds: string[];
  minutes: number;
  days: Date[];
  mine: (Busy & { id: string })[];
  ignoreId?: string;
}) {
  const { live, token, business, serviceIds, minutes, days, mine, ignoreId } = input;
  const [byDay, setByDay] = useState<Record<string, LiveSlot[]> | null>(null);
  const [source, setSource] = useState<AvailabilitySource>(live ? 'loading' : 'device');
  const [tick, setTick] = useState(0);
  const from = dayKey(days[0]);
  const services = serviceIds.join(',');

  useEffect(() => {
    if (!live) {
      setSource('device');
      return;
    }
    let alive = true;
    setSource('loading');
    api
      .availability(
        { business: business.id, services: services.split(','), from, days: days.length, ignore: ignoreId },
        token,
      )
      .then((r) => {
        if (!alive) return;
        setByDay(r.days);
        setSource('live');
      })
      .catch(() => alive && setSource('estimate'));
    return () => {
      alive = false;
    };
  }, [live, token, business.id, services, from, days.length, ignoreId, tick]);

  /** Free times on `day` for one person or anyone. */
  const slotsFor = useCallback(
    (day: Date, staff: string): Slot[] => {
      if (source === 'loading') return [];
      if (source === 'live' && byDay) {
        return (byDay[dayKey(day)] ?? [])
          .filter((s) => staff === 'any' || s.staffIds.includes(staff))
          .map((s) => ({ start: new Date(s.start), staffIds: staff === 'any' ? s.staffIds : [staff] }));
      }
      return freeSlots(business, day, minutes, staff, mine, ignoreId);
    },
    [source, byDay, business, minutes, mine, ignoreId],
  );

  /** Fetches fresh times from the server (after "just taken", or to retry). */
  const reload = useCallback(() => setTick((t) => t + 1), []);

  return { source, slotsFor, reload };
}
