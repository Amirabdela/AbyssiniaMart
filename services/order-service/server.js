import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { isInternalRequest, requireAuth, requireRole } from '../../shared/auth-middleware.js';
import { callService } from '../../shared/service-client.js';
import { createEventPublisher } from '../../shared/event-client.js';

/**
 * ORDER-SERVICE COMPONENT (Port 3004)
 * Owns order persistence, strict status state machine, and public tracking timeline.
 */
export const ALLOWED_TRANSITIONS = {
  PENDING: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function createOrderApp(options = {}) {
  const logger = createLogger('order-service');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'orders.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const publishEvent = options.publishEvent || createEventPublisher('order-service');
  const catalogUrl = options.catalogUrl ?? process.env.CATALOG_SERVICE_URL ?? null;
  const paymentUrl = options.paymentUrl ?? process.env.PAYMENT_SERVICE_URL ?? null;

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      tracking_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL DEFAULT 'Addis Ababa',
      status TEXT NOT NULL,
      subtotal_etb REAL NOT NULL,
      shipping_etb REAL NOT NULL,
      tax_etb REAL NOT NULL,
      total_etb REAL NOT NULL,
      payment_provider TEXT,
      payment_reference TEXT,
      items_json TEXT NOT NULL,
      history_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  function mapOrder(row) {
    if (!row) return null;
    return {
      id: row.id,
      orderNumber: row.order_number,
      trackingCode: row.tracking_code,
      userId: row.user_id,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      shippingAddress: row.shipping_address,
      shippingCity: row.shipping_city,
      status: row.status,
      subtotalEtb: Number(row.subtotal_etb),
      shippingEtb: Number(row.shipping_etb),
      taxEtb: Number(row.tax_etb),
      totalEtb: Number(row.total_etb),
      paymentProvider: row.payment_provider,
      paymentReference: row.payment_reference,
      items: JSON.parse(row.items_json),
      history: JSON.parse(row.history_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  const router = createRouter();

  router.post('/orders', async ({ body, headers, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    if (!body.userId || !Array.isArray(body.items) || body.items.length === 0) {
      throw new HttpError(400, 'userId and non-empty items array are required', 'VALIDATION_ERROR');
    }

    const id = body.id || `ord-${crypto.randomUUID().slice(0, 8)}`;
    const seq = Math.floor(10000 + Math.random() * 89999);
    const orderNumber = body.orderNumber || `ABM-2026-${seq}`;
    const trackingCode = body.trackingCode || `TRK-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${seq % 1000}`;
    const now = body.createdAt || new Date().toISOString();
    const status = body.status || 'PAID';

    const history = Array.isArray(body.history)
      ? body.history
      : [
          { status: 'PENDING', note: 'Order created at checkout', timestamp: now },
          ...(status !== 'PENDING'
            ? [{ status, note: `Sandbox payment confirmed via ${body.paymentProvider || 'gateway'}`, timestamp: now }]
            : []),
        ];

    db.prepare(`
      INSERT INTO orders (
        id, order_number, tracking_code, user_id, customer_name, customer_email,
        shipping_address, shipping_city, status, subtotal_etb, shipping_etb, tax_etb, total_etb,
        payment_provider, payment_reference, items_json, history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      orderNumber,
      trackingCode,
      body.userId,
      body.customerName || 'Customer',
      body.customerEmail || 'customer@example.com',
      body.shippingAddress || 'Bole Sub-City, Addis Ababa',
      body.shippingCity || 'Addis Ababa',
      status,
      Number(body.subtotalEtb || 0),
      Number(body.shippingEtb || 0),
      Number(body.taxEtb || 0),
      Number(body.totalEtb || 0),
      body.paymentProvider || null,
      body.paymentReference || null,
      JSON.stringify(body.items),
      JSON.stringify(history),
      now,
      body.updatedAt || now
    );

    const created = mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));

    if (!body.suppressEvent) {
      await publishEvent(
        'order.placed',
        {
          orderId: created.id,
          orderNumber: created.orderNumber,
          trackingCode: created.trackingCode,
          userId: created.userId,
          customerEmail: created.customerEmail,
          totalEtb: created.totalEtb,
          itemCount: created.items.reduce((sum, i) => sum + Number(i.quantity || 1), 0),
        },
        correlationId
      );
    }

    return { status: 201, body: { order: created } };
  });

  router.get('/orders', async ({ headers, query }) => {
    const internal = isInternalRequest(headers);
    const user = internal ? { role: 'admin', sub: 'internal' } : requireAuth(headers);

    const clauses = ['1=1'];
    const params = [];

    if (user.role !== 'admin') {
      clauses.push('user_id = ?');
      params.push(user.sub);
    } else if (query.userId) {
      clauses.push('user_id = ?');
      params.push(query.userId);
    }

    if (query.status && query.status !== 'all') {
      clauses.push('status = ?');
      params.push(String(query.status).toUpperCase());
    }
    if (query.from) {
      clauses.push('created_at >= ?');
      params.push(String(query.from));
    }
    if (query.to) {
      clauses.push('created_at <= ?');
      params.push(String(query.to).length === 10 ? `${query.to}T23:59:59.999Z` : String(query.to));
    }

    const rows = db
      .prepare(`SELECT * FROM orders WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC`)
      .all(...params);
    return { body: { orders: rows.map(mapOrder), total: rows.length } };
  });

  // Public tracking endpoint (customer can enter orderNumber or trackingCode)
  router.get('/orders/track/:trackingCode', async ({ params }) => {
    const code = String(params.trackingCode || '').trim().toUpperCase();
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(tracking_code) = ? OR UPPER(order_number) = ?')
      .get(code, code);
    if (!row) {
      throw new HttpError(404, `No order found matching tracking code "${code}"`, 'TRACKING_NOT_FOUND');
    }
    const order = mapOrder(row);
    return {
      body: {
        tracking: {
          orderNumber: order.orderNumber,
          trackingCode: order.trackingCode,
          status: order.status,
          shippingCity: order.shippingCity,
          itemCount: order.items.reduce((s, i) => s + Number(i.quantity || 1), 0),
          totalEtb: order.totalEtb,
          paymentProvider: order.paymentProvider,
          history: order.history,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
          allowedNextStatuses: ALLOWED_TRANSITIONS[order.status] || [],
        },
      },
    };
  });

  router.get('/orders/:id', async ({ params, headers }) => {
    const internal = isInternalRequest(headers);
    const user = internal ? { role: 'admin', sub: 'internal' } : requireAuth(headers);
    const row = db.prepare('SELECT * FROM orders WHERE id = ? OR order_number = ?').get(params.id, params.id);
    if (!row) throw new HttpError(404, 'Order not found', 'NOT_FOUND');
    if (user.role !== 'admin' && row.user_id !== user.sub) {
      throw new HttpError(403, 'Forbidden: cannot view another customer order', 'FORBIDDEN');
    }
    return { body: { order: mapOrder(row) } };
  });

  router.patch('/orders/:id/status', async ({ params, body, headers, correlationId }) => {
    requireRole(headers, ['admin']);
    const nextStatus = String(body.status || '').toUpperCase();
    const note = String(body.note || `Order status updated to ${nextStatus}`).trim();

    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(params.id);
    if (!row) throw new HttpError(404, 'Order not found', 'NOT_FOUND');

    const allowed = ALLOWED_TRANSITIONS[row.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new HttpError(
        409,
        `Invalid status transition from ${row.status} to ${nextStatus}. Allowed: ${allowed.join(', ') || 'none (terminal)'}`,
        'INVALID_TRANSITION'
      );
    }

    const now = new Date().toISOString();
    const history = JSON.parse(row.history_json);
    history.push({ status: nextStatus, note, timestamp: now });

    db.prepare('UPDATE orders SET status = ?, history_json = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      JSON.stringify(history),
      now,
      row.id
    );

    const updated = mapOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(row.id));

    // When cancelling a paid order, compensate inventory & payment when downstream URLs are configured
    if (nextStatus === 'CANCELLED' && row.status !== 'PENDING') {
      if (catalogUrl && updated.items.length > 0) {
        await callService(catalogUrl, '/catalog/inventory/release', {
          method: 'POST',
          body: { items: updated.items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity || 1) })) },
          correlationId,
          internal: true,
        }).catch((err) => logger.warn('cancel_stock_release_failed', { orderId: updated.id, error: err.message }));
      }
      if (paymentUrl && updated.paymentReference) {
        await callService(paymentUrl, '/payments/refund', {
          method: 'POST',
          body: {
            reference: updated.paymentReference,
            userId: updated.userId,
            reason: `Order ${updated.orderNumber} cancelled: ${note}`,
          },
          correlationId,
          internal: true,
        }).catch((err) => logger.warn('cancel_payment_refund_failed', { orderId: updated.id, error: err.message }));
      }
    }

    await publishEvent(
      'order.status_changed',
      {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        trackingCode: updated.trackingCode,
        userId: updated.userId,
        customerEmail: updated.customerEmail,
        previousStatus: row.status,
        newStatus: nextStatus,
        note,
      },
      correlationId
    );

    return { body: { order: updated } };
  });

  router.post('/orders/seed', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const list = Array.isArray(body.orders) ? body.orders : [];
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO orders (
        id, order_number, tracking_code, user_id, customer_name, customer_email,
        shipping_address, shipping_city, status, subtotal_etb, shipping_etb, tax_etb, total_etb,
        payment_provider, payment_reference, items_json, history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of list) {
      stmt.run(
        o.id,
        o.orderNumber,
        o.trackingCode,
        o.userId,
        o.customerName,
        o.customerEmail,
        o.shippingAddress,
        o.shippingCity,
        o.status,
        o.subtotalEtb,
        o.shippingEtb,
        o.taxEtb,
        o.totalEtb,
        o.paymentProvider,
        o.paymentReference,
        JSON.stringify(o.items),
        JSON.stringify(o.history),
        o.createdAt,
        o.updatedAt || o.createdAt
      );
    }
    return { status: 201, body: { seeded: list.length } };
  });

  const server = createServiceServer({
    name: 'order-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Order Lifecycle State Machine & Public Shipment Tracking',
      providedInterfaces: [
        'IOrderCreate (POST /orders)',
        'IOrderQuery (GET /orders, /orders/:id)',
        'IOrderTracking (GET /orders/track/:trackingCode)',
        'IOrderStatusAdmin (PATCH /orders/:id/status)',
      ],
      requiredInterfaces: [
        'IEventPublish (order.placed, order.status_changed -> event-bus)',
        'IInventoryReserve release (catalog-service, on cancel)',
        'IPaymentRefund (payment-adapter, on cancel)',
      ],
      contract: 'contracts/openapi.yaml#/paths/~1api~1orders',
      database: 'SQLite (orders.db)',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.ORDER_PORT || process.env.PORT || 3004);
  const { server } = createOrderApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[order-service] listening on http://localhost:${port}`);
  });
}
