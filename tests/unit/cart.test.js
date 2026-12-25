import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createCatalogApp } from '../../services/catalog-service/server.js';
import { createPaymentApp } from '../../services/payment-adapter/server.js';
import { createCartApp } from '../../services/cart-service/server.js';
import { signJwt } from '../../shared/auth-middleware.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('cart-service compensates BOTH stock and payment refund when order creation fails', async () => {
  const catalog = createCatalogApp({ dbPath: ':memory:', publishEvent: async () => {} });
  const catalogPort = await listen(catalog.server);
  const payment = createPaymentApp({ dbPath: ':memory:', publishEvent: async () => {} });
  const paymentPort = await listen(payment.server);

  // Stub order-service that always fails with 500
  const failingOrderServer = http.createServer((req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'ORDER_DOWN', message: 'Simulated DB outage' } }));
  });
  const orderPort = await listen(failingOrderServer);

  const cart = createCartApp({
    dbPath: ':memory:',
    catalogUrl: `http://127.0.0.1:${catalogPort}`,
    paymentUrl: `http://127.0.0.1:${paymentPort}`,
    orderUrl: `http://127.0.0.1:${orderPort}`,
  });
  const cartPort = await listen(cart.server);
  const token = signJwt({ sub: 'u-saga', email: 'saga@aastu.et', fullName: 'Saga User', role: 'customer' });

  try {
    const before = (await (await fetch(`http://127.0.0.1:${catalogPort}/catalog/products/prd-coffee-yirg`)).json()).product.stock;

    await fetch(`http://127.0.0.1:${cartPort}/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ productId: 'prd-coffee-yirg', quantity: 2 }),
    });

    const chk = await fetch(`http://127.0.0.1:${cartPort}/cart/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ shippingAddress: 'Kilinto', provider: 'chapa-sandbox' }),
    });
    assert.equal(chk.status, 500);

    const after = (await (await fetch(`http://127.0.0.1:${catalogPort}/catalog/products/prd-coffee-yirg`)).json()).product.stock;
    assert.equal(after, before, 'Stock must be restored when order-service fails');

    const adminToken = signJwt({ sub: 'adm', role: 'admin' });
    const txRes = await (await fetch(`http://127.0.0.1:${paymentPort}/payments/transactions`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).json();
    assert.equal(txRes.transactions.length, 1);
    assert.equal(txRes.transactions[0].status, 'REFUNDED', 'Succeeded payment must be refunded when order creation fails');
  } finally {
    [cart.server, failingOrderServer, payment.server, catalog.server].forEach((s) => s.close());
    [cart, payment, catalog].forEach((s) => s.close());
  }
});
