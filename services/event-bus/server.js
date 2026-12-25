import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { getInternalApiKey, isInternalRequest, requireRole } from '../../shared/auth-middleware.js';

/**
 * EVENT-BUS COMPONENT (Port 3008)
 * Lightweight HTTP Pub/Sub Mediator enabling loose, event-driven coupling
 * between domain components (documented in contracts/asyncapi.yaml).
 */
export function createEventBusApp(options = {}) {
  const logger = createLogger('event-bus');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'events.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS event_log (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      source TEXT NOT NULL,
      correlation_id TEXT,
      payload_json TEXT NOT NULL,
      delivery_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      event_pattern TEXT NOT NULL,
      target_url TEXT NOT NULL,
      subscriber_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Pre-register notification-service subscriber by default
  const notifUrl = options.notificationUrl || process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006';
  const defaultSubId = 'sub-notification-service';
  db.prepare(`
    INSERT INTO subscriptions (id, event_pattern, target_url, subscriber_name, created_at)
    VALUES (?, '*', ?, 'notification-service', ?)
    ON CONFLICT(id) DO UPDATE SET target_url = excluded.target_url
  `).run(defaultSubId, `${notifUrl.replace(/\/+$/, '')}/events/consume`, new Date().toISOString());

  function matchesPattern(pattern, eventType) {
    if (pattern === '*') return true;
    if (pattern.endsWith('.*')) return eventType.startsWith(pattern.slice(0, -1));
    return pattern === eventType;
  }

  /**
   * Dispatches an event to all matching subscribers.
   * Delivery is intentionally awaited (bounded timeout + 1 retry) so event audit logs
   * immediately reflect subscriber delivery status for deterministic testing and demos.
   */
  async function dispatchEvent(event) {
    const subs = db.prepare('SELECT * FROM subscriptions').all();
    const deliveries = [];
    const internalKey = getInternalApiKey();

    for (const sub of subs) {
      if (!matchesPattern(sub.event_pattern, event.eventType)) continue;
      const started = Date.now();
      let lastErr = null;
      let delivered = false;
      let httpStatus = null;

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const res = await fetch(sub.target_url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Correlation-Id': event.correlationId || '',
              'X-Internal-Key': internalKey,
            },
            body: JSON.stringify(event),
            signal: controller.signal,
          });
          clearTimeout(timer);
          httpStatus = res.status;
          if (res.ok) {
            delivered = true;
            break;
          }
          lastErr = `HTTP ${res.status}`;
        } catch (err) {
          lastErr = err.message;
        }
      }

      deliveries.push({
        subscriber: sub.subscriber_name,
        url: sub.target_url,
        status: delivered ? 'delivered' : httpStatus !== null ? 'failed' : 'unreachable',
        ...(httpStatus !== null ? { httpStatus } : {}),
        ...(delivered ? {} : { error: lastErr }),
        durationMs: Date.now() - started,
      });
    }
    return deliveries;
  }

  const router = createRouter();

  router.post('/events/subscribe', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const { id, eventPattern = '*', targetUrl, subscriberName } = body;
    if (!targetUrl || !subscriberName) {
      throw new HttpError(400, 'targetUrl and subscriberName are required', 'VALIDATION_ERROR');
    }
    const subId = id || `sub-${subscriberName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO subscriptions (id, event_pattern, target_url, subscriber_name, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET event_pattern = excluded.event_pattern, target_url = excluded.target_url
    `).run(subId, eventPattern, targetUrl, subscriberName, now);
    return { status: 201, body: { id: subId, eventPattern, targetUrl, subscriberName, createdAt: now } };
  });

  router.get('/events/subscriptions', async ({ headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const rows = db.prepare('SELECT * FROM subscriptions ORDER BY created_at ASC').all();
    return { body: { subscriptions: rows } };
  });

  router.post('/events/publish', async ({ body, headers, correlationId }) => {
    if (!isInternalRequest(headers)) {
      throw new HttpError(401, 'Internal service key required to publish events', 'UNAUTHORIZED');
    }
    if (!body?.eventType || !body?.source) {
      throw new HttpError(400, 'eventType and source are required', 'VALIDATION_ERROR');
    }
    const event = {
      eventId: body.eventId || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      eventType: body.eventType,
      source: body.source,
      timestamp: body.timestamp || new Date().toISOString(),
      correlationId: body.correlationId || correlationId,
      version: body.version || '1.0',
      payload: body.payload || {},
    };

    const deliveries = await dispatchEvent(event);
    db.prepare(`
      INSERT OR REPLACE INTO event_log
      (event_id, event_type, source, correlation_id, payload_json, delivery_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      event.eventId,
      event.eventType,
      event.source,
      event.correlationId,
      JSON.stringify(event.payload),
      JSON.stringify(deliveries),
      event.timestamp
    );

    logger.info('event_published', { eventType: event.eventType, source: event.source, deliveries });
    return { status: 202, body: { accepted: true, eventId: event.eventId, deliveries } };
  });

  router.get('/events/log', async ({ headers, query }) => {
    requireRole(headers, ['admin']);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
    const eventType = query.eventType;
    const rows = eventType
      ? db.prepare('SELECT * FROM event_log WHERE event_type = ? ORDER BY created_at DESC LIMIT ?').all(eventType, limit)
      : db.prepare('SELECT * FROM event_log ORDER BY created_at DESC LIMIT ?').all(limit);

    const events = rows.map((r) => ({
      eventId: r.event_id,
      eventType: r.event_type,
      source: r.source,
      correlationId: r.correlation_id,
      payload: JSON.parse(r.payload_json),
      deliveries: JSON.parse(r.delivery_json),
      createdAt: r.created_at,
    }));
    const stats = db.prepare(`
      SELECT event_type AS eventType, COUNT(*) AS count
      FROM event_log GROUP BY event_type ORDER BY count DESC
    `).all();
    return { body: { events, stats, total: events.length } };
  });

  const server = createServiceServer({
    name: 'event-bus',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Asynchronous Pub/Sub Mediator',
      providedInterfaces: ['IEventPublish (POST /events/publish)', 'IEventSubscribe (POST /events/subscribe)', 'IEventAudit (GET /events/log)'],
      requiredInterfaces: ['IEventConsumer (HTTP POST webhook on subscribers)'],
      contract: 'contracts/asyncapi.yaml',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.EVENT_BUS_PORT || process.env.PORT || 3008);
  const { server } = createEventBusApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[event-bus] listening on http://localhost:${port}`);
  });
}
