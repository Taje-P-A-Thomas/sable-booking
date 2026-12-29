// Reads the venue catalogue (businesses, services, staff, opening hours) from Postgres.
import type { Db } from './db';
import { HttpError } from './http';

export type VenueService = { id: string; name: string; minutes: number; price: number; note: string | null };
export type VenueStaff = { id: string; name: string; role: string; color: string };
export type Venue = {
  id: string;
  name: string;
  address: string;
  depositPct: number;
  freeCancelHours: number;
  utcOffsetMin: number;
  services: VenueService[];
  staff: VenueStaff[];
  /** Opening hours by weekday (0 = Sunday); a missing day is closed. */
  hours: Record<number, { open: number; close: number }>;
};

type BizRow = {
  id: string;
  name: string;
  category: string;
  tagline: string;
  area: string;
  address: string;
  rating: number;
  review_count: number;
  price_level: number;
  deposit_pct: number;
  free_cancel_hours: number;
  utc_offset_min: number;
};

async function details(c: Db, ids: string[]) {
  // One after another: inside a transaction they share one connection.
  const services = await c.query<VenueService & { business_id: string }>(
    'SELECT business_id, id, name, minutes, price, note FROM services WHERE business_id = ANY($1) ORDER BY sort',
    [ids],
  );
  const staff = await c.query<VenueStaff & { business_id: string }>(
    'SELECT business_id, id, name, role, color FROM staff WHERE business_id = ANY($1) ORDER BY sort',
    [ids],
  );
  const hours = await c.query<{ business_id: string; weekday: number; open_min: number; close_min: number }>(
    'SELECT business_id, weekday, open_min, close_min FROM opening_hours WHERE business_id = ANY($1)',
    [ids],
  );
  return { services: services.rows, staff: staff.rows, hours: hours.rows };
}

function assemble(row: BizRow, d: Awaited<ReturnType<typeof details>>): Venue {
  const hours: Venue['hours'] = {};
  for (const h of d.hours.filter((x) => x.business_id === row.id)) {
    hours[h.weekday] = { open: h.open_min, close: h.close_min };
  }
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    depositPct: row.deposit_pct,
    freeCancelHours: row.free_cancel_hours,
    utcOffsetMin: row.utc_offset_min,
    services: d.services
      .filter((s) => s.business_id === row.id)
      .map(({ id, name, minutes, price, note }) => ({ id, name, minutes, price, note })),
    staff: d.staff
      .filter((s) => s.business_id === row.id)
      .map(({ id, name, role, color }) => ({ id, name, role, color })),
    hours,
  };
}

/** One venue with its services, staff and hours, or a 404. */
export async function loadVenue(c: Db, id: unknown): Promise<Venue> {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) {
    throw new HttpError(400, 'invalid', 'Pick a place first.');
  }
  const { rows } = await c.query<BizRow>('SELECT * FROM businesses WHERE id = $1', [id]);
  if (!rows[0]) throw new HttpError(404, 'not_found', 'That place is no longer on Sable.');
  return assemble(rows[0], await details(c, [id]));
}

/** The whole catalogue, for GET /api/catalog. */
export async function listCatalogue(c: Db) {
  const { rows } = await c.query<BizRow>('SELECT * FROM businesses ORDER BY sort, id');
  const d = await details(
    c,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    ...assemble(r, d),
    category: r.category,
    tagline: r.tagline,
    area: r.area,
    rating: r.rating,
    reviewCount: r.review_count,
    price: r.price_level,
  }));
}

/** Total minutes and price of the picked services, checked against the venue's own list. */
export function priceServices(v: Venue, raw: unknown) {
  const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  const unique = [...new Set(ids)];
  if (!unique.length || unique.length !== ids.length || unique.length > 6) {
    throw new HttpError(400, 'invalid', 'Pick between one and six different services.');
  }
  const picked = unique.map((id) => v.services.find((s) => s.id === id));
  if (picked.some((s) => !s)) throw new HttpError(400, 'invalid', 'One of those services is no longer offered.');
  const list = picked as VenueService[];
  return {
    serviceIds: unique,
    minutes: list.reduce((a, s) => a + s.minutes, 0),
    price: list.reduce((a, s) => a + s.price, 0),
  };
}
