import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventBusApp } from '../../services/event-bus/server.js';
import { createAuthApp } from '../../services/auth-service/server.js';
import { createCatalogApp } from '../../services/catalog-service/server.js';
import { createOrderApp } from '../../services/order-service/server.js';
import { createPaymentApp } from '../../services/payment-adapter/server.js';
import { createNotificationApp } from '../../services/notification-service/server.js';
import { createCartApp } from '../../services/cart-service/server.js';
import { createReportApp } from '../../services/report-service/server.js';
import { createGatewayApp } from '../../services/api-gateway/server.js';
import { createEventPublisher } from '../../shared/event-client.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('END-TO-END integration: all 9 components communicate via Gateway, Saga rollback works, events deliver, and PDF/XLSX export succeeds', async () => {
  // Boot notification-service first so event-bus can register it
  const notif = createNotificationApp({ dbPath: ':memory:' });
  const notifPort = await listen(notif.server);
  const notifUrl = `http://127.0.0.1:${notifPort}`;

  const bus = createEventBusApp({ dbPath: ':memory:', notificationUrl: notifUrl });
  const busPort = await listen(bus.server);
  const busUrl = `http://127.0.0.1:${busPort}`;

  const auth = createAuthApp({ dbPath: ':memory:', publishEvent: createEventPublisher('auth-service', busUrl) });
  const authPort = await listen(auth.server);

  const catalog = createCatalogApp({ dbPath: ':memory:', publishEvent: createEventPublisher('catalog-service', busUrl) });
  const catalogPort = await listen(catalog.server);

  const order = createOrderApp({ dbPath: ':memory:', publishEvent: createEventPublisher('order-service', busUrl) });
  const orderPort = await listen(order.server);

  const payment = createPaymentApp({ dbPath: ':memory:', publishEvent: createEventPublisher('payment-adapter', busUrl) });
  const paymentPort = await listen(payment.server);

  const cart = createCartApp({
    dbPath: ':memory:',
    catalogUrl: `http://127.0.0.1:${catalogPort}`,
    orderUrl: `http://127.0.0.1:${orderPort}`,
    paymentUrl: `http://127.0.0.1:${paymentPort}`,
  });
  const cartPort = await listen(cart.server);

  const report = createReportApp({
    orderUrl: `http://127.0.0.1:${orderPort}`,
    catalogUrl: `http://127.0.0.1:${catalogPort}`,
    paymentUrl: `http://127.0.0.1:${paymentPort}`,
  });
  const reportPort = await listen(report.server);

  const gateway = createGatewayApp({
    authUrl: `http://127.0.0.1:${authPort}`,
    catalogUrl: `http://127.0.0.1:${catalogPort}`,
    cartUrl: `http://127.0.0.1:${cartPort}`,
    orderUrl: `http://127.0.0.1:${orderPort}`,
    paymentUrl: `http://127.0.0.1:${paymentPort}`,
    notificationUrl: notifUrl,
    reportUrl: `http://127.0.0.1:${reportPort}`,
    eventBusUrl: busUrl,
  });
  const gwPort = await listen(gateway.server);
  const gw = `http://127.0.0.1:${gwPort}`;

  try {
    // 1. System health aggregator confirms all 9 components healthy
    const sys = await (await fetch(`${gw}/api/system/status`)).json();
    assert.equal(sys.gateway.totalComponents, 9);
    assert.equal(sys.gateway.healthyComponents, 9);

    // 2. Register new customer via Gateway
    const reg = await (await fetch(`${gw}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'e2e@aastu.et', password: 'Password123', fullName: 'E2E Buyer' }),
    })).json();
    const custHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` };

    // 3. Record initial stock of Yirgacheffe coffee
    const prodBefore = (await (await fetch(`${gw}/api/catalog/products/prd-coffee-yirg`)).json()).product;
    const stockBefore = prodBefore.stock;

    // 4. Add 3 units to cart
    await fetch(`${gw}/api/cart/items`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({ productId: prodBefore.id, quantity: 3 }),
    });

    // 5. Simulate DECLINED sandbox payment -> verify 402 AND Saga stock rollback!
    const declined = await fetch(`${gw}/api/cart/checkout`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        shippingAddress: 'Kilinto Campus',
        shippingCity: 'Addis Ababa',
        provider: 'telebirr-sandbox',
        simulateOutcome: 'decline',
      }),
    });
    assert.equal(declined.status, 402);

    const stockAfterDecline = (await (await fetch(`${gw}/api/catalog/products/prd-coffee-yirg`)).json()).product.stock;
    assert.equal(stockAfterDecline, stockBefore, 'Saga compensation must restore stock on payment decline!');

    // 6. Retry checkout with succeeding Chapa sandbox payment
    const paidRes = await fetch(`${gw}/api/cart/checkout`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        shippingAddress: 'Kilinto Campus',
        shippingCity: 'Addis Ababa',
        provider: 'chapa-sandbox',
        simulateOutcome: 'success',
      }),
    });
    assert.equal(paidRes.status, 201);
    const paid = await paidRes.json();
    assert.equal(paid.order.status, 'PAID');

    // Stock decremented permanently by 3
    const stockAfterPaid = (await (await fetch(`${gw}/api/catalog/products/prd-coffee-yirg`)).json()).product.stock;
    assert.equal(stockAfterPaid, stockBefore - 3);

    // 7. Verify event-bus delivered order.placed notification to customer inbox
    const inbox = await (await fetch(`${gw}/api/notifications`, { headers: custHeaders })).json();
    assert.ok(inbox.notifications.some((n) => n.eventType === 'order.placed' && n.title.includes(paid.order.orderNumber)));

    // 8. Admin login, inspect reports, export PDF & Excel .xlsx
    const adm = await (await fetch(`${gw}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@abyssiniamart.et', password: 'Admin@123' }),
    })).json();
    const admHeaders = { Authorization: `Bearer ${adm.token}` };

    const reportJson = await (await fetch(`${gw}/api/reports/sales`, { headers: admHeaders })).json();
    assert.equal(reportJson.report.kpis.activeOrders, 1);
    assert.equal(reportJson.report.kpis.totalUnitsSold, 3);

    const pdfRes = await fetch(`${gw}/api/reports/export/pdf`, { headers: admHeaders });
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    const xlsxRes = await fetch(`${gw}/api/reports/export/excel`, { headers: admHeaders });
    assert.equal(xlsxRes.status, 200);
    assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml/);
    const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
    assert.equal(xlsxBuf[0], 0x50);
    assert.equal(xlsxBuf[1], 0x4b);

    // 9. Public order tracking works
    const track = await (await fetch(`${gw}/api/orders/track/${paid.order.trackingCode}`)).json();
    assert.equal(track.tracking.orderNumber, paid.order.orderNumber);
  } finally {
    [gateway, report, cart, payment, order, catalog, auth, bus, notif].forEach((s) => s.server?.close());
    [cart, payment, order, catalog, auth, bus, notif].forEach((s) => s.close?.());
  }
});
