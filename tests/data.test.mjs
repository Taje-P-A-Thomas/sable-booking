import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { businesses, byId, categories } from '../src/lib/data.ts';
import { directionsUrl, placePosition } from '../src/lib/places.ts';
import { isPast, servicesOf, totals } from '../src/lib/store.tsx';

describe('business data', () => {
  it('has unique businesses in known categories with sensible hours', () => {
    const ids = businesses.map((b) => b.id);
    assert.equal(new Set(ids).size, ids.length);
    const cats = new Set(categories.map((c) => c.id));
    for (const b of businesses) {
      assert.ok(cats.has(b.category), `${b.id} category`);
      assert.ok(b.open < b.close && b.open >= 0 && b.close <= 24, `${b.id} hours`);
      assert.ok(b.rating > 0 && b.rating <= 5);
      assert.ok(b.depositPct >= 0 && b.depositPct <= 100);
      assert.ok(b.services.length > 0 && b.staff.length > 0);
      assert.equal(new Set(b.services.map((s) => s.id)).size, b.services.length, `${b.id} service ids`);
      for (const s of b.services) assert.ok(s.minutes > 0 && s.minutes % 5 === 0 && s.price > 0, `${b.id}/${s.id}`);
      for (const r of b.reviews) assert.ok(r.stars >= 1 && r.stars <= 5);
    }
  });

  it('looks businesses up by id', () => {
    assert.equal(byId('fade')?.name, 'Fade Factory Barbers');
    assert.equal(byId('missing'), undefined);
  });

  it('adds up the chosen services, ignoring unknown ids', () => {
    const b = byId('halcyon');
    assert.deepEqual(
      servicesOf(b, ['trim', 'nope', 'wash']).map((s) => s.id),
      ['trim', 'wash'],
    );
    assert.deepEqual(totals(b, ['trim', 'wash']), { minutes: 75, price: 6000 });
    assert.deepEqual(totals(b, []), { minutes: 0, price: 0 });
  });

  it('marks a booking past once it has ended', () => {
    const start = new Date(Date.now() - 45 * 60000).toISOString();
    assert.equal(isPast({ start, minutes: 30 }), true);
    assert.equal(isPast({ start, minutes: 60 }), false);
  });
});

describe('maps', () => {
  it('places each business near its area, the same way every time', () => {
    const a = placePosition('New Kingston', 'halcyon');
    assert.deepEqual(placePosition('New Kingston', 'halcyon'), a);
    assert.ok(Math.abs(a[0] - 18.0094) <= 0.0025 && Math.abs(a[1] + 76.7867) <= 0.0025);
    assert.notDeepEqual(placePosition('New Kingston', 'other'), a);
    const fallback = placePosition('Nowhere', 'x');
    assert.ok(Math.abs(fallback[0] - 18.0179) <= 0.0025);
  });

  it('builds a Google Maps directions link', () => {
    assert.equal(
      directionsUrl('Fade & Co', '3 Eastwood Lane', [0, 0]),
      'https://www.google.com/maps/dir/?api=1&destination=Fade%20%26%20Co%2C%203%20Eastwood%20Lane%2C%20Kingston%2C%20Jamaica',
    );
  });
});
