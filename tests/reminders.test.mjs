import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { addToCalendar, removeFromCalendar } from '../src/lib/calendar.ts';
import { LEADS, cancelReminders, leadLabel, scheduleReminders, supported } from '../src/lib/reminders.ts';
import * as calendar from './support/mocks/expo-calendar.mjs';
import * as notifications from './support/mocks/expo-notifications.mjs';

describe('appointment reminders', () => {
  afterEach(() => {
    notifications.calls.length = 0;
  });

  it('labels each lead time', () => {
    assert.deepEqual(
      LEADS.map((l) => leadLabel(l.minutes)),
      ['1 day before', '2 hours before', '30 minutes before'],
    );
    assert.equal(leadLabel(45), '45 min before');
  });

  it('schedules only reminders still in the future', async () => {
    assert.equal(supported, true);
    const start = new Date(Date.now() + 3 * 3600000); // three hours away
    const ids = await scheduleReminders({
      start,
      title: 'Silk press',
      body: 'Halcyon Hair Lounge',
      leads: [1440, 120, 30],
    });
    assert.equal(ids.length, 2, 'the 1-day reminder has already passed');
    const scheduled = notifications.calls.filter(([name]) => name === 'scheduleNotificationAsync').map(([, r]) => r);
    assert.deepEqual(
      scheduled.map((r) => r.content.body),
      ['Halcyon Hair Lounge · 2 hours to go', 'Halcyon Hair Lounge · 30 minutes to go'],
    );
    assert.equal(scheduled[0].trigger.date.getTime(), start.getTime() - 120 * 60000);
  });

  it('cancels scheduled reminders', async () => {
    await cancelReminders(['a', 'b']);
    assert.deepEqual(
      notifications.calls.map(([name, id]) => `${name}:${id}`),
      ['cancelScheduledNotificationAsync:a', 'cancelScheduledNotificationAsync:b'],
    );
  });
});

describe('calendar', () => {
  const event = {
    title: 'Silk press',
    start: new Date(2027, 0, 5, 10),
    end: new Date(2027, 0, 5, 11, 30),
    location: 'Halcyon',
    notes: 'Ref SB-1234',
  };

  it("adds the visit to the phone's calendar with a one-hour alarm", async () => {
    const id = await addToCalendar(event);
    assert.equal(id, 'event-1');
    assert.equal(calendar.state.events[0].calendarId, 'default-cal');
    assert.deepEqual(calendar.state.events[0].alarms, [{ relativeOffset: -60 }]);
    await removeFromCalendar(id);
    assert.equal(calendar.state.events.length, 0);
  });

  it('returns null when calendar access is refused', async () => {
    calendar.state.granted = false;
    try {
      assert.equal(await addToCalendar(event), null);
    } finally {
      calendar.state.granted = true;
    }
  });
});
