import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentApp } from '../../services/payment-adapter/server.js';
import { getInternalApiKey } from '../../shared/auth-middleware.js';

async function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('payment-adapter enforces auth on charge, supports sandboxes, declines, idempotency, and refund', async () => {
  const events = [];
  const { server, close } = createPaymentApp({
    dbPath: ':memory:',
    publishEvent: async (type, payload) => { events.push({ type, payload }); },
  });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  const internalHeaders = { 'Content-Type': 'application/json', 'X-Internal-Key': getInternalApiKey() };

  try {
    const prov = await (await fetch(`${base}/payments/providers`)).json();
    assert.equal(prov.providers.length, 3);
    assert.equal(prov.mode, 'sandbox');

    // Unauthenticated charge must be rejected
    const unauth = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountEtb: 2500, provider: 'chapa-sandbox', customerEmail: 'buyer@example.et' }),
    });
    assert.equal(unauth.status, 401);

    // Succeed with idempotency key
    const r1 = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { ...internalHeaders, 'X-Idempotency-Key': 'idem-key-1' },
      body: JSON.stringify({ amountEtb: 2500, provider: 'chapa-sandbox', customerEmail: 'buyer@example.et', userId: 'u-1' }),
    });
    assert.equal(r1.status, 201);
    const tx1 = (await r1.json()).transaction;
    assert.equal(tx1.status, 'SUCCEEDED');

    // Replay same idempotency key -> returns SAME transaction without double charge
    const r2 = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { ...internalHeaders, 'X-Idempotency-Key': 'idem-key-1' },
      body: JSON.stringify({ amountEtb: 2500, provider: 'chapa-sandbox', customerEmail: 'buyer@example.et', userId: 'u-1' }),
    });
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    assert.equal(j2.idempotentReplay, true);
    assert.equal(j2.transaction.id, tx1.id);

    // Refund succeeded transaction & emit payment.refunded
    const refRes = await fetch(`${base}/payments/refund`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ transactionId: tx1.id, userId: 'u-1', reason: 'Unit test rollback' }),
    });
    assert.equal(refRes.status, 200);
    assert.equal((await refRes.json()).transaction.status, 'REFUNDED');
    assert.equal(events.some((e) => e.type === 'payment.refunded'), true);

    // Replaying refund is idempotent
    const refReplay = await fetch(`${base}/payments/refund`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ transactionId: tx1.id }),
    });
    assert.equal(refReplay.status, 200);
    assert.equal((await refReplay.json()).alreadyRefunded, true);

    // telebirr phone ending 0000 simulates decline
    const decline = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({
        amountEtb: 900,
        provider: 'telebirr-sandbox',
        customerEmail: 'buyer@example.et',
        paymentDetails: { phone: '0911000000' },
      }),
    });
    assert.equal(decline.status, 201);
    const dJson = await decline.json();
    assert.equal(dJson.transaction.status, 'FAILED');
    assert.equal(events.some((e) => e.type === 'payment.failed'), true);
  } finally {
    server.close();
    close();
  }
});
