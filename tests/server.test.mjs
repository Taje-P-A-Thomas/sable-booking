// Server tests against a real Postgres. They run only when TEST_DATABASE_URL is set, for example
//   TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/sable_booking_test npm test
// and they wipe that database first, so never point it at a database you care about.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';

const TEST_URL = process.env.TEST_DATABASE_URL || '';
const skip = TEST_URL ? false : 'TEST_DATABASE_URL is not set';
const safe = /localhost|127\.0\.0\.1/.test(TEST_URL) || /test/i.test(new URL(TEST_URL || 'postgres://x/x').pathname);

let api;
let closeDb;
let ip = 0;

/** Calls one of the api/ handlers the way Vercel would. */
async function call(handler, { method = 'GET', path = '/', body, token, from } = {}) {
  const headers = { 'content-type': 'application/json', 'x-forwarded-for': from || `10.0.0.${++ip % 250}` };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await handler(
    new Request(`http://localhost${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }),
  );
  return { status: res.status, body: await res.json() };
}

const signUp = async (name) => {
  const r = await call(api.auth.POST, {
    method: 'POST',
    body: {
      action: 'signup',
      name,
      email: `${name.toLowerCase()}-${Date.now()}@example.com`,
      password: 'correct horse',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
};

/** A free slot at Fade Factory (open every day) a few days ahead, for one barber. */
async function freeSlot(token, staff = 'dre', services = 'fade', business = 'fade', dayOffset = 3) {
  const from = new Date(Date.now() + dayOffset * 86400000 - 5 * 3600000).toISOString().slice(0, 10);
  const r = await call(api.availability.GET, {
    path: `/api/availability?business=${business}&services=${services}&staff=${staff}&from=${from}&days=3`,
    token,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const slot = Object.values(r.body.days).flat()[0];
  assert.ok(slot, 'expected a free slot');
  return { slot, days: r.body.days };
}

describe('booking server', { skip }, () => {
  before(async () => {
    if (!safe) throw new Error('TEST_DATABASE_URL must be a local or *test* database: the tests wipe it');
    const admin = new pg.Client({ connectionString: TEST_URL });
    await admin.connect();
    await admin.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    await admin.end();
    delete process.env.DATABASE_URL;
    delete process.env.PAYPAL_CLIENT_SECRET;
    const [auth, catalog, availability, bookings, venue, db] = await Promise.all([
      import('../api/auth.ts'),
      import('../api/catalog.ts'),
      import('../api/availability.ts'),
      import('../api/bookings.ts'),
      import('../api/venue.ts'),
      import('../server/db.ts'),
    ]);
    api = { auth, catalog, availability, bookings, venue };
    closeDb = db.closeDb;
  });
  after(async () => closeDb?.());

  it('answers 503 when no database is configured, so the app stays on the device', async () => {
    const r = await call(api.catalog.GET);
    assert.equal(r.status, 503);
    assert.equal(r.body.error, 'offline');
    process.env.DATABASE_URL = TEST_URL;
  });

  it('creates the schema and seeds the catalogue from data.ts', async () => {
    const r = await call(api.catalog.GET);
    assert.equal(r.status, 200);
    assert.equal(r.body.businesses.length, 7);
    const halcyon = r.body.businesses.find((b) => b.id === 'halcyon');
    assert.equal(halcyon.services.find((s) => s.id === 'silk').price, 6500);
    assert.equal(halcyon.hours[0], undefined, 'closed on Sundays');
    assert.deepEqual(halcyon.hours[1], { open: 540, close: 1140 });
  });

  describe('accounts', () => {
    it('validates sign-up with clear messages', async () => {
      const bad = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signup', name: 'Kim', email: 'not-an-email', password: 'correct horse' },
      });
      assert.equal(bad.status, 400);
      assert.equal(bad.body.field, 'email');
      const short = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signup', name: 'Kim', email: 'kim@example.com', password: 'short' },
      });
      assert.match(short.body.message, /at least 8/);
    });

    it('signs up, signs in, knows who is signed in and signs out', async () => {
      const email = `kim-${Date.now()}@example.com`;
      const up = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signup', name: 'Kim', email: email.toUpperCase(), password: 'correct horse' },
      });
      assert.equal(up.status, 201);
      assert.equal(up.body.user.email, email);
      assert.equal(up.body.user.role, 'customer');
      const again = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signup', name: 'Kim', email, password: 'another one' },
      });
      assert.equal(again.status, 409);
      const wrong = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signin', email, password: 'wrong horse' },
      });
      assert.equal(wrong.status, 401);
      const inn = await call(api.auth.POST, {
        method: 'POST',
        body: { action: 'signin', email, password: 'correct horse' },
      });
      assert.equal(inn.status, 200);
      assert.equal((await call(api.auth.GET, { token: inn.body.token })).body.user.email, email);
      await call(api.auth.POST, { method: 'POST', body: { action: 'signout' }, token: inn.body.token });
      assert.equal((await call(api.auth.GET, { token: inn.body.token })).body.user, null);
    });

    it('stores only hashes: salted scrypt passwords and SHA-256 session tokens', async () => {
      const a = await signUp('Hashy');
      const c = new pg.Client({ connectionString: TEST_URL });
      await c.connect();
      const u = await c.query('SELECT password_hash, password_salt FROM users WHERE id = $1', [a.user.id]);
      const s = await c.query('SELECT token_hash FROM sessions WHERE user_id = $1', [a.user.id]);
      await c.end();
      assert.equal(u.rows[0].password_hash.length, 128);
      assert.notEqual(u.rows[0].password_hash, 'correct horse');
      assert.equal(u.rows[0].password_salt.length, 32);
      assert.ok(s.rows.every((r) => r.token_hash !== a.token && r.token_hash.length === 64));
    });

    it('limits sign-in attempts per IP address', async () => {
      const from = '203.0.113.9';
      const tries = [];
      for (let i = 0; i < 11; i++) {
        tries.push(
          (
            await call(api.auth.POST, {
              method: 'POST',
              from,
              body: { action: 'signin', email: 'nobody@example.com', password: 'nope nope' },
            })
          ).status,
        );
      }
      assert.deepEqual(tries.slice(0, 10), Array(10).fill(401));
      assert.equal(tries[10], 429);
    });

    it('signs in to the demo customer with a tidy sample history', async () => {
      const r = await call(api.auth.POST, { method: 'POST', body: { action: 'demo' } });
      assert.equal(r.status, 200);
      assert.equal(r.body.user.isDemo, true);
      const list = await call(api.bookings.GET, { token: r.body.token });
      assert.ok(list.body.bookings.length >= 2 && list.body.bookings.length <= 3);
    });
  });

  describe('availability and bookings', () => {
    it('needs an account to book', async () => {
      const r = await call(api.bookings.POST, { method: 'POST', body: {} });
      assert.equal(r.status, 401);
    });

    it('offers 15-minute starts inside opening hours and none on closed days', async () => {
      const { days } = await freeSlot(null, 'any', 'silk', 'halcyon', 1);
      for (const [day, slots] of Object.entries(days)) {
        if (new Date(`${day}T00:00:00Z`).getUTCDay() === 0) assert.equal(slots.length, 0);
        for (const s of slots) assert.equal(new Date(s.start).getUTCMinutes() % 15, 0);
      }
    });

    it('prices a booking on the server and refuses the same time twice', async () => {
      const a = await signUp('Ana');
      const b = await signUp('Ben');
      const { slot } = await freeSlot(a.token);
      const made = await call(api.bookings.POST, {
        method: 'POST',
        token: a.token,
        body: {
          businessId: 'fade',
          serviceIds: ['fade', 'beard'],
          staffId: 'dre',
          start: slot.start,
          method: 'visa',
          total: 1,
        },
      });
      assert.equal(made.status, 201, JSON.stringify(made.body));
      assert.equal(made.body.booking.total, 3000);
      assert.equal(made.body.booking.minutes, 60);
      const twice = await call(api.bookings.POST, {
        method: 'POST',
        token: b.token,
        body: { businessId: 'fade', serviceIds: ['fade'], staffId: 'dre', start: slot.start, method: 'visa' },
      });
      assert.equal(twice.status, 409);
      assert.equal(twice.body.error, 'slot_taken');
      assert.ok(Array.isArray(twice.body.slots));
      assert.ok(!twice.body.slots.some((s) => s.start === slot.start && s.staffIds.includes('dre')));
    });

    it('lets only one of two people racing for the same time get it', async () => {
      const a = await signUp('Race');
      const b = await signUp('Rival');
      const { slot } = await freeSlot(a.token, 'jah');
      const body = { businessId: 'fade', serviceIds: ['cut'], staffId: 'jah', start: slot.start, method: 'venue' };
      const results = await Promise.all([
        call(api.bookings.POST, { method: 'POST', token: a.token, body }),
        call(api.bookings.POST, { method: 'POST', token: b.token, body }),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    });

    it('takes deposits where the place asks for one', async () => {
      const a = await signUp('Dee');
      const { slot } = await freeSlot(a.token, 'nia', 'silk', 'halcyon', 2);
      const atVenue = await call(api.bookings.POST, {
        method: 'POST',
        token: a.token,
        body: { businessId: 'halcyon', serviceIds: ['silk'], staffId: 'nia', start: slot.start, method: 'venue' },
      });
      assert.equal(atVenue.status, 400);
      const deposit = await call(api.bookings.POST, {
        method: 'POST',
        token: a.token,
        body: { businessId: 'halcyon', serviceIds: ['silk'], staffId: 'nia', start: slot.start, method: 'mc' },
      });
      assert.equal(deposit.body.booking.paid, 1625);
    });

    it('keeps each account to its own bookings, reschedules and cancels with refunds', async () => {
      const a = await signUp('Own');
      const b = await signUp('Other');
      const { slot, days } = await freeSlot(a.token, 'leo', 'shave');
      const made = await call(api.bookings.POST, {
        method: 'POST',
        token: a.token,
        body: { businessId: 'fade', serviceIds: ['shave'], staffId: 'leo', start: slot.start, method: 'visa' },
      });
      const id = made.body.booking.id;
      assert.equal((await call(api.bookings.GET, { token: b.token })).body.bookings.length, 0);
      const steal = await call(api.bookings.PATCH, {
        method: 'PATCH',
        path: `/api/bookings?id=${id}`,
        token: b.token,
        body: { action: 'cancel' },
      });
      assert.equal(steal.status, 404);
      const later = Object.values(days)
        .flat()
        .find((s) => s.start > slot.start && s.staffIds.includes('leo'));
      const moved = await call(api.bookings.PATCH, {
        method: 'PATCH',
        path: `/api/bookings?id=${id}`,
        token: a.token,
        body: { action: 'reschedule', start: later.start, staffId: 'leo' },
      });
      assert.equal(moved.status, 200, JSON.stringify(moved.body));
      assert.equal(moved.body.booking.start, later.start);
      assert.equal(moved.body.booking.paid, 1800);
      const gone = await call(api.bookings.PATCH, {
        method: 'PATCH',
        path: `/api/bookings?id=${id}`,
        token: a.token,
        body: { action: 'cancel' },
      });
      assert.equal(gone.body.refund, 1800);
      assert.equal(gone.body.booking.status, 'cancelled');
      const list = await call(api.bookings.GET, { token: a.token, path: '/api/bookings?limit=1' });
      assert.equal(list.body.bookings.length, 1);
    });

    it('refuses changes in the last two hours', async () => {
      const a = await signUp('Late');
      const c = new pg.Client({ connectionString: TEST_URL });
      await c.connect();
      const start = new Date(Math.ceil((Date.now() + 3600000) / 900000) * 900000);
      await c.query(
        `INSERT INTO bookings (id, ref, business_id, staff_id, user_id, service_ids, start_at, end_at, minutes, total)
         VALUES ('b-late', 'SB-LATE1', 'brightarch', 'drking', $1, '{consult}', $2, $3, 30, 4000)`,
        [a.user.id, start, new Date(start.getTime() + 1800000)],
      );
      await c.end();
      const r = await call(api.bookings.PATCH, {
        method: 'PATCH',
        path: '/api/bookings?id=b-late',
        token: a.token,
        body: { action: 'cancel' },
      });
      assert.equal(r.status, 409);
      assert.match(r.body.message, /last 2 hours/);
    });

    it('checks PayPal sandbox deposits on the server and uses each payment once', async () => {
      const a = await signUp('Pay');
      const { slot } = await freeSlot(a.token, 'grace', 'swed', 'driftwood', 4);
      const body = {
        businessId: 'driftwood',
        serviceIds: ['swed'],
        staffId: 'grace',
        start: slot.start,
        method: 'paypal',
        paypal: { orderId: 'ORDER123TEST', ref: 'SABLE-T-1' },
      };
      const paid = await call(api.bookings.POST, { method: 'POST', token: a.token, body });
      assert.equal(paid.status, 201, JSON.stringify(paid.body));
      assert.deepEqual(paid.body.booking.paypal, { orderId: 'ORDER123TEST', usd: 29.69, checked: false });
      const { slot: other } = await freeSlot(a.token, 'omar', 'swed', 'driftwood', 4);
      const reused = await call(api.bookings.POST, {
        method: 'POST',
        token: a.token,
        body: { ...body, staffId: 'omar', start: other.start },
      });
      assert.equal(reused.status, 409);
      assert.equal(reused.body.error, 'paypal_used');
    });
  });

  describe('venue owner view', () => {
    it('is only for the venue team', async () => {
      const a = await signUp('Nosy');
      assert.equal((await call(api.venue.GET, { token: a.token })).status, 403);
    });

    it("shows the day's bookings, blocks time and marks visits", async () => {
      const owner = (await call(api.auth.POST, { method: 'POST', body: { action: 'demo', as: 'owner' } })).body;
      assert.equal(owner.user.role, 'owner');
      assert.equal(owner.user.venueId, 'halcyon');
      const { slot } = await freeSlot(owner.token, 'kemar', 'trim', 'halcyon', 2);
      const day = new Date(new Date(slot.start).getTime() - 5 * 3600000).toISOString().slice(0, 10);
      const startMin = (new Date(slot.start).getTime() - Date.parse(`${day}T05:00:00Z`)) / 60000;
      const block = await call(api.venue.POST, {
        method: 'POST',
        token: owner.token,
        body: { action: 'block', day, staffId: 'kemar', startMin, minutes: 30, note: 'Training' },
      });
      assert.equal(block.status, 201, JSON.stringify(block.body));
      const after = await call(api.availability.GET, {
        path: `/api/availability?business=halcyon&services=trim&staff=kemar&from=${day}&days=1`,
      });
      assert.ok(!after.body.days[day].some((s) => s.start === slot.start));
      const dayView = await call(api.venue.GET, { token: owner.token, path: `/api/venue?day=${day}` });
      assert.equal(dayView.status, 200);
      assert.ok(dayView.body.items.some((i) => i.kind === 'block' && i.note === 'Training'));
      const samples = dayView.body.items.filter((i) => i.kind === 'sample');
      assert.ok(samples.length);
      // Sample visits stand for real services, so the day's expected takings add up.
      for (const i of samples) {
        assert.equal(i.serviceIds.length, 1);
        assert.ok(i.total > 0, JSON.stringify(i));
      }
      assert.ok(dayView.body.summary.expected > 0);
      const early = dayView.body.items.find((i) => i.kind !== 'block');
      const tooSoon = await call(api.venue.POST, {
        method: 'POST',
        token: owner.token,
        body: { action: 'mark', id: early.id, status: 'arrived' },
      });
      assert.equal(tooSoon.status, 409);
      const un = await call(api.venue.POST, {
        method: 'POST',
        token: owner.token,
        body: { action: 'unblock', id: block.body.id },
      });
      assert.equal(un.status, 200);
    });

    it('prices sample visits that were saved before samples had a service', async () => {
      const owner = (await call(api.auth.POST, { method: 'POST', body: { action: 'demo', as: 'owner' } })).body;
      const day = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
      // 03:00 in Kingston: outside opening hours, so it can't clash with a booking.
      const start = new Date(`${day}T08:00:00Z`);
      const c = new pg.Client({ connectionString: TEST_URL });
      await c.connect();
      await c.query(
        `INSERT INTO bookings (id, ref, business_id, staff_id, kind, customer_name, start_at, end_at, minutes)
         VALUES ('s-old', 'SMP-OLD1', 'halcyon', 'tash', 'sample', 'Tia R.', $1, $2, 30)`,
        [start, new Date(start.getTime() + 1800000)],
      );
      await c.end();
      const r = await call(api.venue.GET, { token: owner.token, path: `/api/venue?day=${day}` });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const old = r.body.items.find((i) => i.id === 's-old');
      assert.deepEqual(old.serviceIds, ['trim']);
      assert.equal(old.total, 2500);
    });

    it('marks a visit that has started as arrived, no-show, or back to booked', async () => {
      const owner = (await call(api.auth.POST, { method: 'POST', body: { action: 'demo', as: 'owner' } })).body;
      const c = new pg.Client({ connectionString: TEST_URL });
      await c.connect();
      const start = new Date(Math.floor((Date.now() - 3600000) / 900000) * 900000);
      await c.query(
        `INSERT INTO bookings (id, ref, business_id, staff_id, customer_name, service_ids, start_at, end_at, minutes, total)
         VALUES ('b-walkin', 'SB-WALK1', 'halcyon', 'tash', 'Walk-in', '{trim}', $1, $2, 30, 2500) ON CONFLICT DO NOTHING`,
        [start, new Date(start.getTime() + 1800000)],
      );
      await c.end();
      for (const status of ['arrived', 'no_show', 'booked']) {
        const r = await call(api.venue.POST, {
          method: 'POST',
          token: owner.token,
          body: { action: 'mark', id: 'b-walkin', status },
        });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.status, status);
      }
    });
  });

  describe('the app client against the server', () => {
    it('signs in to the demo, books, moves and cancels through src/lib/api.ts', async () => {
      const { api: client, ApiError } = await import('../src/lib/api.ts');
      const handlers = {
        auth: api.auth,
        catalog: api.catalog,
        availability: api.availability,
        bookings: api.bookings,
        venue: api.venue,
      };
      const real = globalThis.fetch;
      globalThis.fetch = async (url, init = {}) => {
        const path = String(url).replace(/^https?:\/\/[^/]+/, '');
        const name = path.split('?')[0].replace('/api/', '');
        const method = init.method || 'GET';
        const headers = { ...(init.headers || {}), 'x-forwarded-for': `10.9.0.${++ip % 250}` };
        return handlers[name][method](new Request(`http://localhost${path}`, { ...init, method, headers }));
      };
      try {
        const s = await client.demo('customer');
        assert.equal(s.user.name, 'Alex Morgan');
        const from = new Date(Date.now() + 4 * 86400000 - 5 * 3600000).toISOString().slice(0, 10);
        const av = await client.availability({ business: 'ember', services: ['thread'], from, days: 3 }, s.token);
        const [first, second] = Object.values(av.days).flat();
        const { booking } = await client.book(s.token, {
          businessId: 'ember',
          serviceIds: ['thread'],
          staffId: 'any',
          preferStaff: first.staffIds.at(-1),
          start: first.start,
          method: 'venue',
          payFull: false,
        });
        assert.equal(booking.staffId, first.staffIds.at(-1));
        const moved = await client.reschedule(s.token, booking.id, { start: second.start, staffId: 'any' });
        assert.equal(moved.booking.start, second.start);
        const out = await client.cancel(s.token, booking.id);
        assert.equal(out.booking.status, 'cancelled');
        await assert.rejects(client.cancel(s.token, booking.id), (e) => e instanceof ApiError && e.code === 'too_late');
        const page = await client.bookings(s.token);
        assert.ok(page.bookings.some((b) => b.id === booking.id));
      } finally {
        globalThis.fetch = real;
      }
    });
  });
});
