import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError, isOffline, request } from '../src/lib/api.ts';
import { deviceBooking, fromServer, isHistory, isUpcoming, isVisit } from '../src/lib/bookingModel.ts';
import { payButton } from '../src/lib/checkoutButton.ts';

const later = new Date(Date.now() + 3 * 86400000).toISOString();
const earlier = new Date(Date.now() - 3 * 86400000).toISOString();

describe('talking to the booking server', () => {
  it('treats an unreachable server, a 503 and a missing API as offline, but not a real 404', () => {
    assert.equal(isOffline(new ApiError(0, 'unreachable', 'x')), true);
    assert.equal(isOffline(new ApiError(503, 'offline', 'x')), true);
    assert.equal(isOffline(new ApiError(404, 'offline', 'x')), true);
    assert.equal(isOffline(new ApiError(404, 'not_found', 'That booking is not on your account.')), false);
    assert.equal(isOffline(new Error('x')), false);
  });

  it('sends the session as a bearer token and passes on the server message and fresh slots', async () => {
    const real = globalThis.fetch;
    let seen;
    globalThis.fetch = async (url, init) => {
      seen = { url, init };
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'slot_taken',
          message: 'Someone just took that time.',
          slots: [{ start: later, staffIds: ['dre'] }],
        }),
        { status: 409 },
      );
    };
    try {
      await assert.rejects(
        request('/api/bookings', { method: 'POST', token: 'tok_abcdefghijklmnopqrstuvwxyz', body: {} }),
        (e) => {
          assert.ok(e instanceof ApiError);
          assert.equal(e.code, 'slot_taken');
          assert.equal(e.data.slots.length, 1);
          return true;
        },
      );
      assert.equal(seen.init.headers.authorization, 'Bearer tok_abcdefghijklmnopqrstuvwxyz');
      globalThis.fetch = async () => {
        throw new TypeError('network down');
      };
      await assert.rejects(request('/api/catalog'), (e) => e.status === 0 && isOffline(e));
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe('bookings in the app', () => {
  const server = {
    id: 'b-1',
    ref: 'SB-ABC123',
    businessId: 'fade',
    serviceIds: ['fade'],
    staffId: 'dre',
    start: later,
    minutes: 40,
    total: 2000,
    paid: 0,
    method: 'venue',
    status: 'booked',
    refunded: 0,
    createdAt: 1,
  };

  it('reads server bookings and keeps reminders from the phone', () => {
    const b = fromServer(server, { reminderIds: ['r1'], calendarId: 'c1' });
    assert.equal(b.status, 'upcoming');
    assert.deepEqual(b.reminderIds, ['r1']);
    assert.equal(b.calendarId, 'c1');
    assert.equal(isUpcoming(b), true);
    const arrived = fromServer({ ...server, start: earlier, status: 'arrived' });
    assert.equal(isVisit(arrived), true);
    assert.equal(isHistory(arrived), true);
    assert.equal(isVisit(fromServer({ ...server, start: earlier, status: 'no_show' })), false);
  });

  it('books on the phone with the shared price rules when offline', () => {
    const d = {
      businessId: 'halcyon',
      serviceIds: ['silk', 'trim'],
      staffId: 'any',
      slotStaff: ['kemar'],
      start: later,
    };
    const b = deviceBooking(d, { method: 'visa', payFull: false });
    assert.equal(b.total, 9000);
    assert.equal(b.paid, 2250);
    assert.equal(b.staffId, 'kemar');
    const moved = deviceBooking(
      { ...d, start: earlier },
      { method: 'visa', payFull: false, old: { ...b, reminderIds: [] } },
    );
    assert.equal(moved.id, b.id);
    assert.equal(moved.paid, 2250, 'what was paid moves with the booking');
  });

  it('labels the one main checkout button for each state', () => {
    const base = {
      needsAccount: false,
      held: false,
      busy: false,
      resched: false,
      payingPaypal: false,
      due: 1625,
      usd: 10.16,
    };
    assert.equal(payButton({ ...base, needsAccount: true }).title, 'Sign in to book');
    assert.equal(payButton(base).title, 'Pay J$1,625 and book');
    assert.equal(payButton({ ...base, due: 0 }).title, 'Book now');
    assert.equal(payButton({ ...base, payingPaypal: true }).title, 'Pay US$10.16 with PayPal (test)');
    assert.equal(payButton({ ...base, held: true }).title, 'Book this time');
  });
});
