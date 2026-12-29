import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  amountDue,
  changeBlocked,
  computeSlots,
  isDayKey,
  refundFor,
  shiftDay,
  venueDayKey,
  venueDayStart,
  venueWeekday,
} from '../src/lib/rules.ts';

const HOUR = 3600000;

describe('shared booking rules', () => {
  it('charges nothing, the deposit or the full price', () => {
    assert.equal(amountDue({ price: 6500, depositPct: 25, method: 'visa', payFull: false }), 1625);
    assert.equal(amountDue({ price: 6500, depositPct: 25, method: 'visa', payFull: true }), 6500);
    assert.equal(amountDue({ price: 3000, depositPct: 0, method: 'mc', payFull: false }), 3000);
    assert.equal(amountDue({ price: 3000, depositPct: 0, method: 'venue', payFull: false }), 0);
  });

  it('refunds in full only outside the free-cancellation window', () => {
    const now = 0;
    assert.equal(refundFor({ paid: 1625, startMs: 25 * HOUR, freeCancelHours: 24, now }), 1625);
    assert.equal(refundFor({ paid: 1625, startMs: 23 * HOUR, freeCancelHours: 24, now }), 0);
  });

  it('stops changes in the last two hours and after the venue marks a visit', () => {
    const now = 0;
    assert.equal(changeBlocked('reschedule', { startMs: 3 * HOUR, status: 'booked', now }), null);
    assert.match(changeBlocked('reschedule', { startMs: HOUR, status: 'booked', now }), /moved/);
    assert.match(changeBlocked('cancel', { startMs: HOUR, status: 'upcoming', now }), /cancelled in the app/);
    assert.match(changeBlocked('cancel', { startMs: -HOUR, status: 'booked', now }), /started/);
    assert.match(changeBlocked('cancel', { startMs: 5 * HOUR, status: 'arrived', now }), /marked/);
    assert.match(changeBlocked('cancel', { startMs: 5 * HOUR, status: 'cancelled', now }), /already cancelled/);
  });

  it('works in the venue’s own day (Kingston, UTC-5)', () => {
    assert.equal(isDayKey('2026-12-29'), true);
    assert.equal(isDayKey('2026-13-40'), false);
    assert.equal(isDayKey(42), false);
    assert.equal(new Date(venueDayStart('2026-12-29')).toISOString(), '2026-12-29T05:00:00.000Z');
    assert.equal(venueDayKey(Date.parse('2026-12-30T03:00:00Z')), '2026-12-29');
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(venueWeekday('2026-12-27'), 0);
  });

  it('offers 15-minute starts that fit the whole visit and skip busy people', () => {
    const dayStart = venueDayStart('2027-01-05');
    const busy = [{ staffId: 'a', start: dayStart + 9 * HOUR, end: dayStart + 10 * HOUR }];
    const slots = computeSlots({
      dayStart,
      openMin: 9 * 60,
      closeMin: 11 * 60,
      minutes: 60,
      staffIds: ['a', 'b'],
      busy,
      now: dayStart,
    });
    assert.equal(slots.length, 5); // 9:00, 9:15, 9:30, 9:45, 10:00
    assert.deepEqual(slots[0].staffIds, ['b']);
    assert.deepEqual(slots[4].staffIds, ['a', 'b']);
    const late = computeSlots({
      dayStart,
      openMin: 540,
      closeMin: 660,
      minutes: 60,
      staffIds: ['b'],
      busy,
      now: dayStart + 10 * HOUR,
    });
    assert.equal(late.length, 0, 'nothing within 30 minutes of now');
  });
});
