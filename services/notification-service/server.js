import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { isInternalRequest, requireAuth, requireRole } from '../../shared/auth-middleware.js';

/**
 * NOTIFICATION-SERVICE COMPONENT (Port 3006)
 * Reusable event-driven notification component supporting:
 *  - In-app notifications (bell badge + read/unread state)
 *  - Simulated Email outbox log
 *  - Simulated SMS outbox log
 * Subscribes to domain events published via event-bus (AsyncAPI contract).
 */
export function createNotificationApp(options = {}) {
  const logger = createLogger('notification-service');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'notifications.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      recipient TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('in_app', 'email', 'sms')),
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  function insertNotification({ userId = null, recipient, channel, eventType, title, message, createdAt }) {
    const id = `ntf-${crypto.randomUUID().slice(0, 8)}`;
    const now = createdAt || new Date().toISOString();
    db.prepare(`
      INSERT INTO notifications (id, user_id, recipient, channel, event_type, title, message, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, userId, recipient, channel, eventType, title, message, now);
    return id;
  }

  // Seed a welcoming notification for the default accounts on first boot
  if (db.prepare('SELECT COUNT(*) AS cnt FROM notifications').get().cnt === 0) {
    insertNotification({
      userId: 'usr-admin-001',
      recipient: 'admin@abyssiniamart.et',
      channel: 'in_app',
      eventType: 'stock.low',
      title: 'Low Stock Alert: VoltEdge 20,000mAh Power Bank',
      message: 'Only 4 units remain in inventory (SKU: ELC-PWR-20K). Consider restocking soon.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    });
    insertNotification({
      userId: 'usr-cust-001',
      recipient: 'customer@abyssiniamart.et',
      channel: 'in_app',
      eventType: 'user.registered',
      title: 'Welcome to AbyssiniaMart!',
      message: 'Use sandbox payment methods (Chapa, telebirr, Test Card) to test checkout safely.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    });
  }

  function mapNotification(row) {
    return {
      id: row.id,
      userId: row.user_id,
      recipient: row.recipient,
      channel: row.channel,
      eventType: row.event_type,
      title: row.title,
      message: row.message,
      isRead: Boolean(row.is_read),
      createdAt: row.created_at,
    };
  }

  // Translates domain events into multi-channel notifications
  function handleDomainEvent(event) {
    const { eventType, payload = {}, timestamp } = event;
    const createdIds = [];

    switch (eventType) {
      case 'user.registered':
        createdIds.push(
          insertNotification({
            userId: payload.userId,
            recipient: payload.email || 'customer',
            channel: 'in_app',
            eventType,
            title: 'Welcome to AbyssiniaMart!',
            message: `Hello ${payload.fullName || 'Customer'}, your account is ready. Enjoy shopping with sandbox checkout.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: payload.userId,
            recipient: payload.email || 'customer',
            channel: 'email',
            eventType,
            title: '[Simulated Email] Account Created',
            message: `Welcome email queued for ${payload.email}.`,
            createdAt: timestamp,
          })
        );
        break;

      case 'order.placed':
        createdIds.push(
          insertNotification({
            userId: payload.userId,
            recipient: payload.customerEmail || 'customer',
            channel: 'in_app',
            eventType,
            title: `Order Confirmed: ${payload.orderNumber}`,
            message: `Your order of ${Number(payload.totalEtb || 0).toLocaleString()} ETB (${payload.itemCount || 1} item(s)) is confirmed. Tracking code: ${payload.trackingCode}.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: payload.userId,
            recipient: payload.customerEmail || 'customer',
            channel: 'email',
            eventType,
            title: `[Simulated Email] Receipt for ${payload.orderNumber}`,
            message: `Receipt & tracking link (${payload.trackingCode}) sent to ${payload.customerEmail}.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: payload.userId,
            recipient: payload.customerEmail || 'customer',
            channel: 'sms',
            eventType,
            title: `[Simulated SMS] Order ${payload.orderNumber}`,
            message: `AbyssiniaMart: Order ${payload.orderNumber} confirmed. Track with ${payload.trackingCode}.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: 'usr-admin-001',
            recipient: 'admin@abyssiniamart.et',
            channel: 'in_app',
            eventType,
            title: `New Order Received: ${payload.orderNumber}`,
            message: `Customer ${payload.customerEmail} placed an order worth ${Number(payload.totalEtb || 0).toLocaleString()} ETB.`,
            createdAt: timestamp,
          })
        );
        break;

      case 'order.status_changed':
        createdIds.push(
          insertNotification({
            userId: payload.userId,
            recipient: payload.customerEmail || 'customer',
            channel: 'in_app',
            eventType,
            title: `Order ${payload.orderNumber} is now ${payload.newStatus}`,
            message: payload.note || `Status changed from ${payload.previousStatus} to ${payload.newStatus}.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: payload.userId,
            recipient: payload.customerEmail || 'customer',
            channel: 'email',
            eventType,
            title: `[Simulated Email] Status Update: ${payload.orderNumber}`,
            message: `Your order moved from ${payload.previousStatus} to ${payload.newStatus}. ${payload.note || ''}`,
            createdAt: timestamp,
          })
        );
        break;

      case 'payment.succeeded':
        createdIds.push(
          insertNotification({
            userId: payload.userId || null,
            recipient: payload.customerEmail || 'customer',
            channel: 'email',
            eventType,
            title: `[Simulated Email] Payment Received (${payload.reference})`,
            message: `Sandbox payment of ${Number(payload.amountEtb || 0).toLocaleString()} ETB succeeded via ${payload.provider}.`,
            createdAt: timestamp,
          })
        );
        break;

      case 'payment.failed':
        createdIds.push(
          insertNotification({
            userId: payload.userId || null,
            recipient: payload.customerEmail || 'customer',
            channel: 'email',
            eventType,
            title: `[Simulated Email] Payment Failed (${payload.orderNumber || 'Checkout'})`,
            message: `Sandbox charge via ${payload.provider} failed: ${payload.failureReason || 'Declined'}. Reserved stock was released.`,
            createdAt: timestamp,
          })
        );
        break;

      case 'payment.refunded':
        createdIds.push(
          insertNotification({
            userId: payload.userId || null,
            recipient: payload.customerEmail || 'customer',
            channel: 'email',
            eventType,
            title: `[Simulated Email] Payment Refunded (${payload.reference})`,
            message: `Sandbox payment of ${Number(payload.amountEtb || 0).toLocaleString()} ETB via ${payload.provider} was refunded: ${payload.failureReason || 'Saga rollback / cancellation'}.`,
            createdAt: timestamp,
          }),
          insertNotification({
            userId: payload.userId || null,
            recipient: payload.customerEmail || 'customer',
            channel: 'in_app',
            eventType,
            title: `Refund Issued: ${payload.orderNumber || payload.reference}`,
            message: `ETB ${Number(payload.amountEtb || 0).toLocaleString()} sandbox charge was refunded automatically.`,
            createdAt: timestamp,
          })
        );
        break;

      case 'stock.low':
        createdIds.push(
          insertNotification({
            userId: 'usr-admin-001',
            recipient: 'admin@abyssiniamart.et',
            channel: 'in_app',
            eventType,
            title: `Low Stock Alert: ${payload.name}`,
            message: `SKU ${payload.sku} has only ${payload.remainingStock} unit(s) remaining.`,
            createdAt: timestamp,
          })
        );
        break;

      default:
        logger.info('ignored_event', { eventType });
    }

    return createdIds;
  }

  const router = createRouter();

  // Event-Bus webhook endpoint (AsyncAPI consumer)
  router.post('/events/consume', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) {
      throw new HttpError(401, 'Internal service key required', 'UNAUTHORIZED');
    }
    if (!body?.eventType) {
      throw new HttpError(400, 'eventType required', 'VALIDATION_ERROR');
    }
    const ids = handleDomainEvent(body);
    return { status: 202, body: { processed: true, notificationsCreated: ids.length, ids } };
  });

  // Direct send interface (allows reuse by other projects without an event bus)
  router.post('/notifications/send', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    if (!body.title || !body.message || !body.recipient) {
      throw new HttpError(400, 'recipient, title, and message are required', 'VALIDATION_ERROR');
    }
    const id = insertNotification({
      userId: body.userId || null,
      recipient: body.recipient,
      channel: body.channel || 'in_app',
      eventType: body.eventType || 'manual.notification',
      title: body.title,
      message: body.message,
    });
    return { status: 201, body: { id } };
  });

  router.get('/notifications', async ({ headers, query }) => {
    const user = requireAuth(headers);
    const channel = query.channel;

    let rows;
    if (user.role === 'admin' && query.scope === 'all') {
      rows = channel
        ? db.prepare('SELECT * FROM notifications WHERE channel = ? ORDER BY created_at DESC LIMIT 150').all(channel)
        : db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 150').all();
    } else {
      rows = channel
        ? db
            .prepare('SELECT * FROM notifications WHERE (user_id = ? OR recipient = ?) AND channel = ? ORDER BY created_at DESC LIMIT 100')
            .all(user.sub, user.email, channel)
        : db
            .prepare('SELECT * FROM notifications WHERE (user_id = ? OR recipient = ?) AND channel = ? ORDER BY created_at DESC LIMIT 100')
            .all(user.sub, user.email, 'in_app');
    }

    const notifications = rows.map(mapNotification);
    const unreadRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM notifications WHERE (user_id = ? OR recipient = ?) AND channel = 'in_app' AND is_read = 0")
      .get(user.sub, user.email);

    return {
      body: {
        notifications,
        unreadCount: Number(unreadRow.cnt || 0),
        total: notifications.length,
      },
    };
  });

  router.patch('/notifications/:id/read', async ({ params, headers }) => {
    const user = requireAuth(headers);
    const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(params.id);
    if (!row) throw new HttpError(404, 'Notification not found', 'NOT_FOUND');
    if (user.role !== 'admin' && row.user_id !== user.sub && row.recipient !== user.email) {
      throw new HttpError(403, 'Forbidden', 'FORBIDDEN');
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(params.id);
    const updated = db.prepare('SELECT * FROM notifications WHERE id = ?').get(params.id);
    return { body: { notification: mapNotification(updated) } };
  });

  router.post('/notifications/read-all', async ({ headers }) => {
    const user = requireAuth(headers);
    const info = db
      .prepare("UPDATE notifications SET is_read = 1 WHERE (user_id = ? OR recipient = ?) AND channel = 'in_app' AND is_read = 0")
      .run(user.sub, user.email);
    return { body: { markedRead: info.changes } };
  });

  const server = createServiceServer({
    name: 'notification-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Reusable Event-Driven Notification Component (in-app, Email, SMS outbox)',
      providedInterfaces: [
        'IEventConsumer (POST /events/consume)',
        'INotificationSend (POST /notifications/send)',
        'INotificationInbox (GET /notifications, PATCH /notifications/:id/read)',
      ],
      requiredInterfaces: ['None (pure event consumer / reusable sink)'],
      contract: 'contracts/asyncapi.yaml',
      database: 'SQLite (notifications.db)',
    },
  });

  return { server, db, handleDomainEvent, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.NOTIFICATION_PORT || process.env.PORT || 3006);
  const { server } = createNotificationApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[notification-service] listening on http://localhost:${port}`);
  });
}
