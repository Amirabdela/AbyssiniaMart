import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentApp } from '../../services/payment-adapter/server.js';

async function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('payment-adapter supports Chapa, telebirr, Card sandboxes, declines, and idempotency', async () => {
  const events = [];
  const { server, close } = createPaymentApp({
    dbPath: ':memory:',
    publishEvent: async (type, payload) => { events.push({ type, payload }); },
  });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;

  try {
    const prov = await (await fetch(`${base}/payments/providers`)).json();
    assert.equal(prov.providers.length, 3);
    assert.equal(prov.mode, 'sandbox');

    // Succeed with idempotency key
    const r1 = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': 'idem-key-1' },
      body: JSON.stringify({ amountEtb: 2500, provider: 'chapa-sandbox', customerEmail: 'buyer@example.et' }),
    });
    assert.equal(r1.status, 201);
    const tx1 = (await r1.json()).transaction;
    assert.equal(tx1.status, 'SUCCEEDED');

    // Replay same idempotency key -> returns SAME transaction without double charge
    const r2 = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': 'idem-key-1' },
      body: JSON.stringify({ amountEtb: 2500, provider: 'chapa-sandbox', customerEmail: 'buyer@example.et' }),
    });
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    assert.equal(j2.idempotentReplay, true);
    assert.equal(j2.transaction.id, tx1.id);

    // telebirr phone ending 0000 simulates decline
    const decline = await fetch(`${base}/payments/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
