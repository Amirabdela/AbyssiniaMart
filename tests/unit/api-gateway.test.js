import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createGatewayApp } from '../../services/api-gateway/server.js';
import { getInternalApiKey } from '../../shared/auth-middleware.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('api-gateway strips spoofed X-Internal-Key and blocks internal-only routes', async () => {
  let seenInternalHeader = undefined;
  const echoAuth = http.createServer((req, res) => {
    seenInternalHeader = req.headers['x-internal-key'];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  const authPort = await listen(echoAuth);

  const gw = createGatewayApp({
    authUrl: `http://127.0.0.1:${authPort}`,
    catalogUrl: 'http://127.0.0.1:1', // intentionally unreachable for 503 test
  });
  const gwPort = await listen(gw.server);
  const base = `http://127.0.0.1:${gwPort}`;

  try {
    // Spoofed X-Internal-Key must be stripped before reaching backend
    const proxied = await fetch(`${base}/api/auth/users`, {
      headers: { 'X-Internal-Key': getInternalApiKey() },
    });
    assert.equal(proxied.status, 200);
    assert.equal(seenInternalHeader, undefined, 'Gateway must strip caller X-Internal-Key');

    // Internal-only routes must return 403 at gateway
    for (const p of ['/api/auth/seed-user', '/api/orders/seed', '/api/payments/seed', '/api/catalog/inventory/release', '/api/events/publish', '/api/events/consume']) {
      const res = await fetch(`${base}${p}`, { method: 'POST' });
      assert.equal(res.status, 403, `Expected 403 for internal route ${p}`);
    }

    // Unreachable backend yields clean 503 JSON
    const down = await fetch(`${base}/api/catalog/products`);
    assert.equal(down.status, 503);
  } finally {
    gw.server.close();
    echoAuth.close();
  }
});
