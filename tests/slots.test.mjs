import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { byId } from '../src/lib/data.ts';
import {
  addDays,
  dayKey,
  duration,
  freeSlots,
  isOpenNow,
  nextFree,
  relDay,
  sameDay,
  startOfDay,
} from '../src/lib/slots.ts';

// Tuesday 15 Dec 2026, 7:00 AM local time: before any business opens.
const NOW = new Date(2026, 11, 15, 7, 0).getTime();
const halcyon = byId('halcyon'); // 9 to 19, closed Sundays, three stylists

describe('date helpers', () => {
  it('keys, adds and compares days', () => {
    const d = new Date(2026, 1, 28, 18);
    assert.equal(dayKey(d), '2026-02-28');
    assert.equal(dayKey(addDays(d, 1)), '2026-03-01');
    assert.equal(startOfDay(d).getHours(), 0);
    assert.equal(sameDay(d, new Date(2026, 1, 28, 1)), true);
    assert.equal(sameDay(d, addDays(d, 1)), false);
  });

  it('describes visit lengths', () => {
    assert.equal(duration(45), '45 min');
    assert.equal(duration(60), '1 h');
    assert.equal(duration(150), '2 h 30 min');
  });
});

describe('free slots', () => {
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
  afterEach(() => mock.timers.reset());

  const tomorrow = () => addDays(startOfDay(new Date(NOW)), 1);

  it('offers nothing on a closed day', () => {
    const sunday = new Date(2026, 11, 20);
    assert.equal(sunday.getDay(), 0);
    assert.deepEqual(freeSlots(halcyon, sunday, 30, 'any', []), []);
  });

  it('offers 15-minute starts that fit inside opening hours', () => {
    const slots = freeSlots(halcyon, tomorrow(), 90, 'any', []);
    assert.ok(slots.length > 0);
    for (const s of slots) {
      const mins = s.start.getHours() * 60 + s.start.getMinutes();
      assert.equal(mins % 15, 0);
      assert.ok(mins >= 9 * 60 && mins + 90 <= 19 * 60);
      assert.ok(s.staffIds.length > 0 && s.staffIds.every((id) => halcyon.staff.some((st) => st.id === id)));
    }
  });

  it('is stable between renders', () => {
    const a = freeSlots(halcyon, tomorrow(), 45, 'nia', []).map((s) => s.start.getTime());
    const b = freeSlots(halcyon, tomorrow(), 45, 'nia', []).map((s) => s.start.getTime());
    assert.deepEqual(a, b);
  });

  it("blocks the user's own bookings, except the one being rescheduled", () => {
    const [first] = freeSlots(halcyon, tomorrow(), 30, 'nia', []);
    const start = first.start.getTime();
    const mine = [{ id: 'b1', staffId: 'nia', start, end: start + 30 * 60000 }];
    const blocked = freeSlots(halcyon, tomorrow(), 30, 'nia', mine).map((s) => s.start.getTime());
    assert.ok(!blocked.includes(start));
    const ignoring = freeSlots(halcyon, tomorrow(), 30, 'nia', mine, 'b1').map((s) => s.start.getTime());
    assert.ok(ignoring.includes(start));
  });

  it('skips times less than half an hour away', () => {
    mock.timers.setTime(new Date(2026, 11, 15, 12, 0).getTime());
    for (const s of freeSlots(halcyon, startOfDay(new Date()), 30, 'any', [])) {
      assert.ok(s.start.getTime() >= Date.now() + 30 * 60000);
    }
  });

  it('finds the next free slot within a week', () => {
    const next = nextFree(halcyon, 30, []);
    assert.ok(next instanceof Date);
    assert.ok(next.getTime() > NOW);
  });

  it('knows when a place is open', () => {
    assert.equal(isOpenNow(halcyon, new Date(2026, 11, 15, 10)), true);
    assert.equal(isOpenNow(halcyon, new Date(2026, 11, 15, 19)), false);
    assert.equal(isOpenNow(halcyon, new Date(2026, 11, 20, 12)), false); // Sunday
  });

  it('names nearby days', () => {
    assert.equal(relDay(new Date(NOW)), 'Today');
    assert.equal(relDay(addDays(new Date(NOW), 1)), 'Tomorrow');
    assert.equal(
      relDay(addDays(new Date(NOW), 3)),
      addDays(new Date(NOW), 3).toLocaleDateString(undefined, { weekday: 'long' }),
    );
  });
});
