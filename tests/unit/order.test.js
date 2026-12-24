import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderApp } from '../../services/order-service/server.js';
import { signJwt, getInternalApiKey } from '../../shared/auth-middleware.js';

async function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('order-service enforces lifecycle state machine and public tracking lookup', async () => {
  const events = [];
  const { server, close } = createOrderApp({
    dbPath: ':memory:',
    publishEvent: async (type, payload) => { events.push({ type, payload }); },
  });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  const adminToken = signJwt({ sub: 'admin-1', role: 'admin' });

  try {
    const createRes = await fetch(`${base}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': getInternalApiKey() },
      body: JSON.stringify({
        userId: 'cust-1',
        customerName: 'Demo User',
        customerEmail: 'demo@example.et',
        status: 'PAID',
        subtotalEtb: 1000,
        shippingEtb: 180,
        taxEtb: 150,
        totalEtb: 1330,
        paymentProvider: 'chapa-sandbox',
        items: [{ productId: 'p1', name: 'Coffee', category: 'Coffee & Spices', quantity: 1, unitPriceEtb: 1000, lineTotalEtb: 1000 }],
      }),
    });
    assert.equal(createRes.status, 201);
    const order = (await createRes.json()).order;
    assert.equal(events[0].type, 'order.placed');

    // Invalid jump PAID -> DELIVERED must return 409
    const bad = await fetch(`${base}/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'DELIVERED' }),
    });
    assert.equal(bad.status, 409);

    // Valid step PAID -> PROCESSING -> SHIPPED
    const s1 = await fetch(`${base}/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'PROCESSING', note: 'Packed at hub' }),
    });
    assert.equal(s1.status, 200);

    // Public tracking endpoint needs no auth
    const trk = await fetch(`${base}/orders/track/${order.trackingCode}`);
    assert.equal(trk.status, 200);
    const trkJson = await trk.json();
    assert.equal(trkJson.tracking.status, 'PROCESSING');
    assert.equal(trkJson.tracking.history.length, 3);
  } finally {
    server.close();
    close();
  }
});
