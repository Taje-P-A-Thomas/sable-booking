import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { POST } from '../api/paypal-verify.ts';
import {
  capturedOrderId,
  checkoutPageUrl,
  checkPayment,
  isOrderId,
  isPaypalEnabled,
  isRef,
  JMD_PER_USD,
  newPaymentRef,
  parseAmount,
  paypalOrder,
  paypalSdkUrl,
  returnLink,
  safeReturnUrl,
  usdFromJmd,
  usdText,
  verifyUrl,
  WEB_PREVIEW_URL,
} from '../src/lib/paypal.ts';
import { loadPending, pendingFor, savePending } from '../src/lib/paypalCheckout.ts';
import { orderMatches, paypalApiBase, paypalCredentials, verifyPaypalOrder } from '../src/lib/paypalVerify.ts';
import { paymentLabel, paypalUsed } from '../src/lib/store.tsx';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const paidOrder = (over = {}) => ({
  id: 'ORDER123',
  status: 'COMPLETED',
  purchase_units: [
    {
      custom_id: 'SABLE-REF-1',
      amount: { currency_code: 'USD', value: '25.50' },
      payments: { captures: [{ status: 'COMPLETED' }] },
    },
  ],
  ...over,
});

describe('PayPal helpers', () => {
  it('is only switched on by a client ID', () => {
    assert.equal(isPaypalEnabled(undefined), false);
    assert.equal(isPaypalEnabled('  '), false);
    assert.equal(isPaypalEnabled('abc'), true);
    assert.equal(paypalSdkUrl('a b'), 'https://www.paypal.com/sdk/js?client-id=a%20b&currency=USD&intent=capture');
  });

  it('converts J$ to US dollars at the fixed demo rate, to the cent', () => {
    assert.equal(usdFromJmd(JMD_PER_USD * 10), 10);
    assert.equal(usdFromJmd(15120), Math.round((15120 / JMD_PER_USD) * 100) / 100);
    assert.equal(usdFromJmd(0), 0.01);
    assert.equal(usdText(94.5), 'US$94.50');
  });

  it('builds a one-unit USD order tagged with the checkout reference', () => {
    const o = paypalOrder('x'.repeat(200), 12.3, 'SABLE-A');
    assert.equal(o.intent, 'CAPTURE');
    assert.equal(o.purchase_units.length, 1);
    assert.equal(o.purchase_units[0].description.length, 127);
    assert.deepEqual(o.purchase_units[0].amount, { currency_code: 'USD', value: '12.30' });
    assert.equal(o.purchase_units[0].custom_id, 'SABLE-A');
  });

  it('only counts completed captures', () => {
    assert.equal(capturedOrderId({ status: 'COMPLETED', id: 'ABC' }), 'ABC');
    assert.equal(capturedOrderId({ status: 'APPROVED', id: 'ABC' }), null);
    assert.equal(capturedOrderId(null), null);
  });

  it('checks references, order ids and amounts from links', () => {
    const ref = newPaymentRef(
      () => 0.5,
      () => 1700000000000,
    );
    assert.ok(isRef(ref), ref);
    assert.ok(ref.startsWith('SABLE-'));
    assert.equal(isRef('<script>'), false);
    assert.equal(isOrderId('5O190127TN364715T'), true);
    assert.equal(isOrderId('abc'), false);
    assert.equal(parseAmount('25.50'), 25.5);
    assert.equal(parseAmount('0'), null);
    assert.equal(parseAmount('1e3'), null);
    assert.equal(parseAmount('20000'), null);
    assert.equal(parseAmount(undefined), null);
  });

  it('sends buyers back only to app links, never to a website', () => {
    assert.equal(safeReturnUrl('sable://paypal-return'), 'sable://paypal-return');
    assert.equal(safeReturnUrl('exp://192.168.1.5:8081/--/paypal-return'), 'exp://192.168.1.5:8081/--/paypal-return');
    assert.equal(safeReturnUrl('https://evil.example/steal'), 'sable://paypal-return');
    assert.equal(safeReturnUrl('exp://host/--/elsewhere'), 'sable://paypal-return');
    assert.equal(safeReturnUrl(undefined), 'sable://paypal-return');
    assert.equal(
      returnLink('https://evil.example', 'ORDER1', 'SABLE-A'),
      'sable://paypal-return?order=ORDER1&ref=SABLE-A',
    );
  });

  it('links the phone to the web preview page and its server check', () => {
    const url = new URL(checkoutPageUrl(12.5, 'SABLE-A', 'sable://paypal-return'));
    assert.equal(url.origin, WEB_PREVIEW_URL);
    assert.equal(url.pathname, '/paypal-checkout');
    assert.equal(url.searchParams.get('amount'), '12.50');
    assert.equal(url.searchParams.get('ref'), 'SABLE-A');
    assert.equal(url.searchParams.get('return'), 'sable://paypal-return');
    assert.equal(verifyUrl('web'), '/api/paypal-verify');
    assert.equal(verifyUrl('android'), `${WEB_PREVIEW_URL}/api/paypal-verify`);
  });
});

describe('checking a payment from the app', () => {
  const input = { orderId: 'ORDER123', usd: 25.5, ref: 'SABLE-REF-1' };

  it('is checked when the server says PayPal verified it', async () => {
    let sent;
    const r = await checkPayment(input, {
      url: '/api/paypal-verify',
      fetchImpl: async (_u, init) => {
        sent = JSON.parse(init.body);
        return json({ ok: true, status: 'verified' });
      },
    });
    assert.deepEqual(r, { ok: true, checked: true });
    assert.deepEqual(sent, { orderId: 'ORDER123', amount: '25.50', ref: 'SABLE-REF-1' });
  });

  it('goes through unchecked when the server has no secret or is missing', async () => {
    const noSecret = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => json({ ok: true, status: 'unverified', reason: 'PAYPAL_CLIENT_SECRET is not set' }),
    });
    assert.deepEqual(noSecret, { ok: true, checked: false, note: 'PAYPAL_CLIENT_SECRET is not set' });
    const html = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => new Response('<html>', { status: 200 }),
    });
    assert.equal(html.ok && html.checked, false);
    const down = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => {
        throw new TypeError('offline');
      },
    });
    assert.equal(down.ok && down.checked, false);
  });

  it('is refused when PayPal says the payment does not match', async () => {
    const r = await checkPayment(input, {
      url: 'x',
      fetchImpl: async () => json({ ok: false, reason: 'amount does not match the checkout total' }, 409),
    });
    assert.deepEqual(r, { ok: false, reason: 'amount does not match the checkout total' });
  });
});

describe('server check with PayPal', () => {
  const env = { NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret' };
  const paypal = (order, orderStatus = 200) => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return url.endsWith('/v1/oauth2/token') ? json({ access_token: 'token' }) : json(order, orderStatus);
    };
    return { calls, fetchImpl };
  };

  it('uses the sandbox unless PAYPAL_ENV is live, and needs both keys', () => {
    assert.equal(paypalApiBase({}), 'https://api-m.sandbox.paypal.com');
    assert.equal(paypalApiBase({ PAYPAL_ENV: 'LIVE' }), 'https://api-m.paypal.com');
    assert.equal(paypalCredentials({ NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'id' }), null);
    assert.deepEqual(paypalCredentials(env), { clientId: 'id', secret: 'secret' });
  });

  it('verifies a completed USD order for the exact amount and reference', async () => {
    const { calls, fetchImpl } = paypal(paidOrder());
    assert.deepEqual(await verifyPaypalOrder('ORDER123', 25.5, 'SABLE-REF-1', { env, fetchImpl }), {
      ok: true,
      status: 'verified',
    });
    assert.equal(calls[0].url, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
    assert.equal(calls[1].url, 'https://api-m.sandbox.paypal.com/v2/checkout/orders/ORDER123');
  });

  it('rejects orders that pay for something else', () => {
    assert.match(orderMatches(paidOrder(), 'ORDER123', 30, 'SABLE-REF-1'), /amount/);
    assert.match(orderMatches(paidOrder(), 'ORDER123', 25.5, 'OTHER'), /another checkout/);
    assert.match(orderMatches(paidOrder({ status: 'APPROVED' }), 'ORDER123', 25.5, 'SABLE-REF-1'), /status/);
    assert.match(orderMatches(paidOrder(), 'OTHER', 25.5, 'SABLE-REF-1'), /order id/);
    const jmd = paidOrder();
    jmd.purchase_units[0].amount.currency_code = 'JMD';
    assert.match(orderMatches(jmd, 'ORDER123', 25.5, 'SABLE-REF-1'), /currency/);
  });

  it('rejects unknown orders and marks the rest unverified when PayPal cannot answer', async () => {
    assert.equal(
      (await verifyPaypalOrder('ORDER123', 25.5, 'R', { env, fetchImpl: paypal({}, 404).fetchImpl })).ok,
      false,
    );
    const broken = await verifyPaypalOrder('ORDER123', 25.5, 'R', { env, fetchImpl: paypal({}, 500).fetchImpl });
    assert.equal(broken.ok && broken.status, 'unverified');
    const noSecret = await verifyPaypalOrder('ORDER123', 25.5, 'R', { env: {}, fetchImpl: paypal({}).fetchImpl });
    assert.equal(noSecret.ok && noSecret.status, 'unverified');
  });

  it('answers the app through /api/paypal-verify', async () => {
    const bad = await POST(new Request('http://x/api/paypal-verify', { method: 'POST', body: '{"orderId":"x"}' }));
    assert.equal(bad.status, 400);
    const body = JSON.stringify({ orderId: 'ORDER123', amount: '25.50', ref: 'SABLE-REF-1' });
    const saved = process.env.PAYPAL_CLIENT_SECRET;
    delete process.env.PAYPAL_CLIENT_SECRET;
    const res = await POST(new Request('http://x/api/paypal-verify', { method: 'POST', body }));
    if (saved !== undefined) process.env.PAYPAL_CLIENT_SECRET = saved;
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'unverified');
  });
});

describe('PayPal bookings in the app', () => {
  it('keeps a phone booking until the buyer comes back with its reference', async () => {
    const draft = { businessId: 'x', serviceIds: ['s'], staffId: 'any', start: '2027-01-05T15:00:00.000Z' };
    await savePending({ ref: 'SABLE-A', usd: 10, due: 1600, payFull: false, draft });
    const p = await loadPending();
    assert.equal(pendingFor(p, 'SABLE-A')?.usd, 10);
    assert.deepEqual(pendingFor(p, 'SABLE-A')?.draft, draft);
    assert.equal(pendingFor(p, 'SABLE-B'), null);
    assert.equal(pendingFor(p, 'SABLE-A', p.at + 3 * 3600 * 1000), null);
  });

  it('uses each PayPal payment once and says it was a test', () => {
    const bookings = [{ method: 'paypal', paypal: { orderId: 'ORDER123', usd: 10, checked: false } }];
    assert.equal(paypalUsed(bookings, 'ORDER123'), true);
    assert.equal(paypalUsed(bookings, 'ORDER999'), false);
    assert.equal(paymentLabel(bookings[0]), 'PayPal sandbox, test, not server-checked');
    assert.equal(paymentLabel({ method: 'paypal', paypal: { checked: true } }), 'PayPal sandbox, test, checked');
    assert.equal(paymentLabel({ method: 'visa' }), 'Visa 4242, demo');
    assert.equal(paymentLabel({ method: 'venue' }), '');
  });
});
