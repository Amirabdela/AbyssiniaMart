import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createEventBusApp } from '../../services/event-bus/server.js';
import { getInternalApiKey, signJwt } from '../../shared/auth-middleware.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('event-bus pattern routing, retry once on failure, and RBAC on audit log', async () => {
  let hits = 0;
  const flakyConsumer = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      hits += 1;
      if (hits === 1) {
        res.writeHead(500);
        res.end('temporary error');
      } else {
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }
    });
  });
  const consumerPort = await listen(flakyConsumer);

  const bus = createEventBusApp({
    dbPath: ':memory:',
    notificationUrl: `http://127.0.0.1:${consumerPort}`,
  });
  const busPort = await listen(bus.server);
  const base = `http://127.0.0.1:${busPort}`;
  const internalHeaders = { 'Content-Type': 'application/json', 'X-Internal-Key': getInternalApiKey() };

  try {
    // Public caller without internal key cannot publish events
    const unauth = await fetch(`${base}/events/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'order.placed', source: 'spoof' }),
    });
    assert.equal(unauth.status, 401);

    // Publish event -> first webhook returns 500, retry succeeds with 202
    const pub = await fetch(`${base}/events/publish`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ eventType: 'order.placed', source: 'order-service', payload: { orderNumber: 'ABM-1' } }),
    });
    assert.equal(pub.status, 202);
    const pubJson = await pub.json();
    assert.equal(hits, 2);
    assert.equal(pubJson.deliveries[0].status, 'delivered');

    // Customer cannot read event audit log
    const custToken = signJwt({ sub: 'c1', role: 'customer' });
    const forbid = await fetch(`${base}/events/log`, { headers: { Authorization: `Bearer ${custToken}` } });
    assert.equal(forbid.status, 403);

    // Admin can read audit log
    const admToken = signJwt({ sub: 'a1', role: 'admin' });
    const log = await (await fetch(`${base}/events/log`, { headers: { Authorization: `Bearer ${admToken}` } })).json();
    assert.equal(log.total, 1);
    assert.equal(log.events[0].eventType, 'order.placed');
  } finally {
    bus.server.close();
    bus.close();
    flakyConsumer.close();
  }
});
