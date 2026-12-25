import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { requireAuth } from '../../shared/auth-middleware.js';
import { callService } from '../../shared/service-client.js';

/**
 * CART-SERVICE COMPONENT (Port 3003)
 * Shopping Cart & Checkout Orchestrator (Sequential + Saga-style Compensation pattern).
 *
 * Orchestrates:
 *   1. Reserve stock in catalog-service
 *   2. Charge sandbox payment in payment-adapter (with idempotency key)
 *   3. If payment fails -> compensate by releasing reserved stock!
 *   4. Persist order in order-service (which emits order.placed -> event-bus -> notification-service)
 *   5. Clear user's cart
 */
export function createCartApp(options = {}) {
  const logger = createLogger('cart-service');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'cart.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const catalogUrl = options.catalogUrl || process.env.CATALOG_SERVICE_URL || 'http://localhost:3002';
  const orderUrl = options.orderUrl || process.env.ORDER_SERVICE_URL || 'http://localhost:3004';
  const paymentUrl = options.paymentUrl || process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005';

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS cart_items (
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      added_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id)
    );
  `);

  function calculateTotals(items) {
    const subtotalEtb = Number(items.reduce((sum, i) => sum + i.lineTotalEtb, 0).toFixed(2));
    // Free delivery over 5,000 ETB
    const shippingEtb = subtotalEtb === 0 ? 0 : subtotalEtb >= 5000 ? 0 : 180;
    // 15% Ethiopian VAT (demo synthetic calculation)
    const taxEtb = Number((subtotalEtb * 0.15).toFixed(2));
    const totalEtb = Number((subtotalEtb + shippingEtb + taxEtb).toFixed(2));
    return { subtotalEtb, shippingEtb, taxEtb, totalEtb, freeShippingThresholdEtb: 5000 };
  }

  async function buildCartResponse(userId, correlationId) {
    const rows = db.prepare('SELECT * FROM cart_items WHERE user_id = ? ORDER BY added_at ASC').all(userId);
    const enriched = [];

    for (const row of rows) {
      try {
        const res = await callService(catalogUrl, `/catalog/products/${row.product_id}`, { correlationId });
        const p = res.product;
        enriched.push({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          imageUrl: p.imageUrl,
          priceEtb: p.priceEtb,
          availableStock: p.stock,
          quantity: row.quantity,
          lineTotalEtb: Number((p.priceEtb * row.quantity).toFixed(2)),
        });
      } catch {
        // Product may have been archived — remove gracefully
        db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(userId, row.product_id);
      }
    }

    const totals = calculateTotals(enriched);
    const itemCount = enriched.reduce((sum, i) => sum + i.quantity, 0);
    return { items: enriched, itemCount, ...totals };
  }

  const router = createRouter();

  router.get('/cart', async ({ headers, correlationId }) => {
    const user = requireAuth(headers);
    const cart = await buildCartResponse(user.sub, correlationId);
    return { body: { cart } };
  });

  router.post('/cart/items', async ({ headers, body, correlationId }) => {
    const user = requireAuth(headers);
    const productId = String(body.productId || '').trim();
    const quantity = Number(body.quantity ?? 1);
    if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
      throw new HttpError(400, 'Valid productId and positive integer quantity required', 'VALIDATION_ERROR');
    }

    const { product } = await callService(catalogUrl, `/catalog/products/${productId}`, { correlationId });
    const existing = db
      .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
      .get(user.sub, productId);
    const newQty = (existing ? existing.quantity : 0) + quantity;
    if (newQty > product.stock) {
      throw new HttpError(409, `Only ${product.stock} unit(s) available for ${product.name}`, 'INSUFFICIENT_STOCK');
    }

    db.prepare(`
      INSERT INTO cart_items (user_id, product_id, quantity, added_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = excluded.quantity
    `).run(user.sub, productId, newQty, new Date().toISOString());

    const cart = await buildCartResponse(user.sub, correlationId);
    return { body: { cart } };
  });

  router.patch('/cart/items/:productId', async ({ headers, params, body, correlationId }) => {
    const user = requireAuth(headers);
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new HttpError(400, 'quantity must be a non-negative integer', 'VALIDATION_ERROR');
    }
    if (quantity === 0) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(user.sub, params.productId);
    } else {
      const { product } = await callService(catalogUrl, `/catalog/products/${params.productId}`, { correlationId });
      if (quantity > product.stock) {
        throw new HttpError(409, `Only ${product.stock} unit(s) available for ${product.name}`, 'INSUFFICIENT_STOCK');
      }
      db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?').run(
        quantity,
        user.sub,
        params.productId
      );
    }
    const cart = await buildCartResponse(user.sub, correlationId);
    return { body: { cart } };
  });

  router.delete('/cart/items/:productId', async ({ headers, params, correlationId }) => {
    const user = requireAuth(headers);
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(user.sub, params.productId);
    const cart = await buildCartResponse(user.sub, correlationId);
    return { body: { cart } };
  });

  router.delete('/cart', async ({ headers }) => {
    const user = requireAuth(headers);
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.sub);
    return { body: { cart: { items: [], itemCount: 0, ...calculateTotals([]) } } };
  });

  // Orchestrated Checkout Workflow (Saga with compensating stock release)
  router.post('/cart/checkout', async ({ headers, body, correlationId }) => {
    const user = requireAuth(headers);
    const rows = db.prepare('SELECT * FROM cart_items WHERE user_id = ?').all(user.sub);
    if (rows.length === 0) {
      throw new HttpError(400, 'Your shopping cart is empty', 'EMPTY_CART');
    }

    const shippingAddress = String(body.shippingAddress || '').trim();
    const shippingCity = String(body.shippingCity || 'Addis Ababa').trim();
    const provider = String(body.provider || 'chapa-sandbox');
    const simulateOutcome = body.simulateOutcome === 'decline' ? 'decline' : 'success';
    const paymentDetails = body.paymentDetails || {};

    if (!shippingAddress) {
      throw new HttpError(400, 'Shipping address is required for checkout', 'VALIDATION_ERROR');
    }

    // Step 1: Atomically reserve stock in catalog-service
    const reserveRes = await callService(catalogUrl, '/catalog/inventory/reserve', {
      method: 'POST',
      body: { items: rows.map((r) => ({ productId: r.product_id, quantity: r.quantity })) },
      correlationId,
      internal: true,
    });
    const reservedItems = reserveRes.reserved;
    const totals = calculateTotals(reservedItems);
    // Collision-safe order number using random 3-byte hex suffix
    const orderNumber = `ABM-2026-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const idempotencyKey = headers['x-idempotency-key'] || `chk-${user.sub}-${crypto.randomUUID().slice(0, 8)}`;

    // Step 2: Charge sandbox payment via payment-adapter
    let paymentTx;
    try {
      const payRes = await callService(paymentUrl, '/payments/charge', {
        method: 'POST',
        body: {
          orderNumber,
          amountEtb: totals.totalEtb,
          provider,
          userId: user.sub,
          customerEmail: user.email,
          simulateOutcome,
          paymentDetails,
        },
        headers: { 'X-Idempotency-Key': idempotencyKey },
        correlationId,
        internal: true,
      });
      paymentTx = payRes.transaction;
    } catch (err) {
      // Compensate: release reserved stock if payment service fails
      await callService(catalogUrl, '/catalog/inventory/release', {
        method: 'POST',
        body: { items: rows.map((r) => ({ productId: r.product_id, quantity: r.quantity })) },
        correlationId,
        internal: true,
      }).catch(() => {});
      throw err;
    }

    if (paymentTx.status !== 'SUCCEEDED') {
      // Compensate: payment declined -> restore reserved stock immediately
      await callService(catalogUrl, '/catalog/inventory/release', {
        method: 'POST',
        body: { items: rows.map((r) => ({ productId: r.product_id, quantity: r.quantity })) },
        correlationId,
        internal: true,
      }).catch(() => {});
      throw new HttpError(
        402,
        paymentTx.failureReason || 'Sandbox payment was declined. Reserved stock has been restored.',
        'PAYMENT_DECLINED',
        { transaction: paymentTx }
      );
    }

    // Step 3: Persist order in order-service (triggers order.placed event)
    let order;
    try {
      const orderRes = await callService(orderUrl, '/orders', {
        method: 'POST',
        body: {
          orderNumber,
          userId: user.sub,
          customerName: user.fullName || user.email,
          customerEmail: user.email,
          shippingAddress,
          shippingCity,
          status: 'PAID',
          ...totals,
          paymentProvider: paymentTx.provider,
          paymentReference: paymentTx.reference,
          items: reservedItems,
        },
        correlationId,
        internal: true,
      });
      order = orderRes.order;
    } catch (err) {
      // Full Saga compensation: refund succeeded payment AND release reserved stock
      await Promise.allSettled([
        callService(paymentUrl, '/payments/refund', {
          method: 'POST',
          body: {
            transactionId: paymentTx.id,
            userId: user.sub,
            reason: `Automatic Saga refund: order creation failed (${err.message})`,
          },
          correlationId,
          internal: true,
        }),
        callService(catalogUrl, '/catalog/inventory/release', {
          method: 'POST',
          body: { items: rows.map((r) => ({ productId: r.product_id, quantity: r.quantity })) },
          correlationId,
          internal: true,
        }),
      ]);
      throw err;
    }

    // Step 4: Clear cart
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.sub);

    return {
      status: 201,
      body: {
        order,
        payment: paymentTx,
        message: `Order ${order.orderNumber} placed successfully! Track with ${order.trackingCode}.`,
      },
    };
  });

  const server = createServiceServer({
    name: 'cart-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Shopping Cart & Checkout Saga Orchestrator',
      providedInterfaces: [
        'ICartManagement (GET/DELETE /cart, POST/PATCH/DELETE /cart/items)',
        'ICheckoutWorkflow (POST /cart/checkout)',
      ],
      requiredInterfaces: [
        'IProductCatalog & IInventoryReserve (catalog-service)',
        'IPaymentCharge & IPaymentRefund (payment-adapter)',
        'IOrderCreate (order-service)',
      ],
      compositionStyle: 'Sequential Orchestration with Saga Compensation',
      contract: 'contracts/openapi.yaml#/paths/~1api~1cart',
      database: 'SQLite (cart.db)',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.CART_PORT || process.env.PORT || 3003);
  const { server } = createCartApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[cart-service] listening on http://localhost:${port}`);
  });
}
