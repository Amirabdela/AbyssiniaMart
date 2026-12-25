import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { isInternalRequest, requireRole } from '../../shared/auth-middleware.js';
import { createEventPublisher } from '../../shared/event-client.js';

/**
 * PAYMENT-ADAPTER COMPONENT (Port 3005)
 * Implements the Adapter / Strategy Pattern for pluggable sandbox payment gateways.
 * All providers implement the unified IPaymentProvider interface: `charge(request)`.
 *
 * IMPORTANT: SANDBOX / MOCK ONLY — NEVER uses real money or live API credentials!
 */

class ChapaSandboxAdapter {
  constructor() {
    this.id = 'chapa-sandbox';
    this.name = 'Chapa Test Mode (Sandbox)';
    this.currency = 'ETB';
    this.description = 'Simulated Chapa checkout gateway for ETB payments. Zero real charges.';
  }
  async charge(req) {
    const failed = req.simulateOutcome === 'decline' || String(req.paymentDetails?.phone || '').endsWith('0000');
    const reference = `CHAPA-TX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      provider: this.id,
      reference,
      status: failed ? 'FAILED' : 'SUCCEEDED',
      failureReason: failed ? 'Insufficient sandbox wallet balance (simulated decline)' : null,
      rawResponse: { mode: 'sandbox', gateway: 'chapa-mock-v1', tx_ref: reference, status: failed ? 'failed' : 'success' },
    };
  }
}

class TelebirrSandboxAdapter {
  constructor() {
    this.id = 'telebirr-sandbox';
    this.name = 'telebirr Sandbox Wallet';
    this.currency = 'ETB';
    this.description = 'Simulated telebirr mobile money prompt (use any 09xxxxxxxx; ending in 0000 declines).';
  }
  async charge(req) {
    const phone = String(req.paymentDetails?.phone || '0911000101');
    const failed = req.simulateOutcome === 'decline' || phone.endsWith('0000');
    const reference = `TB-SBX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      provider: this.id,
      reference,
      status: failed ? 'FAILED' : 'SUCCEEDED',
      failureReason: failed ? 'Customer cancelled telebirr USSD prompt (simulated decline)' : null,
      rawResponse: { mode: 'sandbox', gateway: 'telebirr-mock-v1', trade_no: reference, msisdn: phone },
    };
  }
}

class CardSandboxAdapter {
  constructor() {
    this.id = 'card-sandbox';
    this.name = 'Test Card Gateway (Sandbox)';
    this.currency = 'ETB';
    this.description = 'Simulated card processor. Test card ending 4242 succeeds; ending 0002 declines.';
  }
  async charge(req) {
    const last4 = String(req.paymentDetails?.cardLast4 || '4242');
    const failed = req.simulateOutcome === 'decline' || last4 === '0002';
    const reference = `CARD-SBX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      provider: this.id,
      reference,
      status: failed ? 'FAILED' : 'SUCCEEDED',
      failureReason: failed ? 'Card issuer declined sandbox transaction (test card 0002)' : null,
      rawResponse: { mode: 'sandbox', gateway: 'card-mock-v1', auth_code: failed ? null : 'SBX-OK', last4 },
    };
  }
}

export function createPaymentApp(options = {}) {
  const logger = createLogger('payment-adapter');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'payments.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const publishEvent = options.publishEvent || createEventPublisher('payment-adapter');

  // Registry of pluggable payment adapters
  const adapters = new Map([
    ['chapa-sandbox', new ChapaSandboxAdapter()],
    ['telebirr-sandbox', new TelebirrSandboxAdapter()],
    ['card-sandbox', new CardSandboxAdapter()],
  ]);

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE,
      order_number TEXT,
      provider TEXT NOT NULL,
      reference TEXT NOT NULL,
      amount_etb REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'ETB',
      status TEXT NOT NULL CHECK(status IN ('SUCCEEDED', 'FAILED', 'REFUNDED')),
      customer_email TEXT NOT NULL,
      failure_reason TEXT,
      raw_response_json TEXT,
      created_at TEXT NOT NULL
    );
  `);

  function mapTx(row) {
    if (!row) return null;
    return {
      id: row.id,
      idempotencyKey: row.idempotency_key,
      orderNumber: row.order_number,
      provider: row.provider,
      reference: row.reference,
      amountEtb: Number(row.amount_etb),
      currency: row.currency,
      status: row.status,
      customerEmail: row.customer_email,
      failureReason: row.failure_reason,
      rawResponse: row.raw_response_json ? JSON.parse(row.raw_response_json) : null,
      createdAt: row.created_at,
    };
  }

  const router = createRouter();

  router.get('/payments/providers', async () => {
    const providers = Array.from(adapters.values()).map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      mode: 'sandbox',
      description: a.description,
    }));
    return { body: { providers, mode: 'sandbox' } };
  });

  router.post('/payments/charge', async ({ body, headers, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const providerId = String(body.provider || 'chapa-sandbox');
    const adapter = adapters.get(providerId);
    if (!adapter) {
      throw new HttpError(400, `Unknown sandbox payment provider: ${providerId}`, 'INVALID_PROVIDER');
    }

    const amountEtb = Number(body.amountEtb);
    if (!Number.isFinite(amountEtb) || amountEtb <= 0) {
      throw new HttpError(400, 'amountEtb must be greater than 0', 'VALIDATION_ERROR');
    }
    const customerEmail = String(body.customerEmail || '').trim();
    if (!customerEmail) {
      throw new HttpError(400, 'customerEmail is required', 'VALIDATION_ERROR');
    }

    // Idempotency support prevents double charges on network retries
    const idempotencyKey = headers['x-idempotency-key'] || body.idempotencyKey || null;
    if (idempotencyKey) {
      const existing = db.prepare('SELECT * FROM transactions WHERE idempotency_key = ?').get(idempotencyKey);
      if (existing) {
        return { status: 200, body: { transaction: mapTx(existing), idempotentReplay: true } };
      }
    }

    const outcome = await adapter.charge({
      amountEtb,
      orderNumber: body.orderNumber,
      customerEmail,
      simulateOutcome: body.simulateOutcome || 'success',
      paymentDetails: body.paymentDetails || {},
    });

    const id = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const now = body.createdAt || new Date().toISOString();

    db.prepare(`
      INSERT INTO transactions
      (id, idempotency_key, order_number, provider, reference, amount_etb, currency, status, customer_email, failure_reason, raw_response_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ETB', ?, ?, ?, ?, ?)
    `).run(
      id,
      idempotencyKey,
      body.orderNumber || null,
      outcome.provider,
      outcome.reference,
      amountEtb,
      outcome.status,
      customerEmail,
      outcome.failureReason,
      JSON.stringify(outcome.rawResponse),
      now
    );

    const tx = mapTx(db.prepare('SELECT * FROM transactions WHERE id = ?').get(id));

    if (!body.suppressEvent) {
      await publishEvent(
        tx.status === 'SUCCEEDED' ? 'payment.succeeded' : 'payment.failed',
        {
          transactionId: tx.id,
          reference: tx.reference,
          orderNumber: tx.orderNumber,
          provider: tx.provider,
          amountEtb: tx.amountEtb,
          status: tx.status,
          userId: body.userId || null,
          customerEmail: tx.customerEmail,
          failureReason: tx.failureReason,
        },
        correlationId
      );
    }

    return { status: 201, body: { transaction: tx } };
  });

  // Compensating / admin refund endpoint for Saga rollback or order cancellation
  router.post('/payments/refund', async ({ body, headers, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const reference = String(body.reference || '').trim();
    const transactionId = String(body.transactionId || '').trim();
    const reason = String(body.reason || 'Saga compensation rollback / order cancellation').trim();
    if (!reference && !transactionId) {
      throw new HttpError(400, 'reference or transactionId is required', 'VALIDATION_ERROR');
    }
    const row = transactionId
      ? db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId)
      : db.prepare('SELECT * FROM transactions WHERE reference = ?').get(reference);
    if (!row) throw new HttpError(404, 'Transaction not found', 'NOT_FOUND');
    if (row.status === 'REFUNDED') {
      return { status: 200, body: { transaction: mapTx(row), alreadyRefunded: true } };
    }
    if (row.status !== 'SUCCEEDED') {
      throw new HttpError(409, `Cannot refund transaction in status ${row.status}`, 'INVALID_STATE');
    }
    db.prepare('UPDATE transactions SET status = ?, failure_reason = ? WHERE id = ?').run('REFUNDED', reason, row.id);
    const updated = mapTx(db.prepare('SELECT * FROM transactions WHERE id = ?').get(row.id));
    if (!body.suppressEvent) {
      await publishEvent(
        'payment.refunded',
        {
          transactionId: updated.id,
          reference: updated.reference,
          orderNumber: updated.orderNumber,
          provider: updated.provider,
          amountEtb: updated.amountEtb,
          status: updated.status,
          userId: body.userId || null,
          customerEmail: updated.customerEmail,
          failureReason: reason,
        },
        correlationId
      );
    }
    return { status: 200, body: { transaction: updated } };
  });

  router.get('/payments/transactions', async ({ headers, query }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const clauses = ['1=1'];
    const params = [];
    if (query.status) {
      clauses.push('status = ?');
      params.push(String(query.status).toUpperCase());
    }
    if (query.provider) {
      clauses.push('provider = ?');
      params.push(String(query.provider));
    }
    const rows = db
      .prepare(`SELECT * FROM transactions WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC`)
      .all(...params);
    const transactions = rows.map(mapTx);

    const summary = db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'SUCCEEDED' THEN 1 ELSE 0 END) AS succeeded,
        SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status = 'SUCCEEDED' THEN amount_etb ELSE 0 END) AS totalVolumeEtb
      FROM transactions
    `).get();

    return {
      body: {
        transactions,
        summary: {
          total: Number(summary.total || 0),
          succeeded: Number(summary.succeeded || 0),
          failed: Number(summary.failed || 0),
          successRatePct: summary.total ? Number(((summary.succeeded / summary.total) * 100).toFixed(1)) : 0,
          totalVolumeEtb: Number((summary.totalVolumeEtb || 0).toFixed(2)),
        },
      },
    };
  });

  // Seed endpoint for realistic synthetic transaction history
  router.post('/payments/seed', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const records = Array.isArray(body.transactions) ? body.transactions : [];
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO transactions
      (id, idempotency_key, order_number, provider, reference, amount_etb, currency, status, customer_email, failure_reason, raw_response_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ETB', ?, ?, ?, ?, ?)
    `);
    for (const r of records) {
      stmt.run(
        r.id,
        r.idempotencyKey || `seed-${r.id}`,
        r.orderNumber,
        r.provider,
        r.reference,
        r.amountEtb,
        r.status,
        r.customerEmail,
        r.failureReason || null,
        JSON.stringify({ mode: 'sandbox', seeded: true }),
        r.createdAt
      );
    }
    return { status: 201, body: { seeded: records.length } };
  });

  const server = createServiceServer({
    name: 'payment-adapter',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Reusable Sandbox Payment Adapter (Adapter/Strategy pattern)',
      mode: 'sandbox-only (no real money)',
      providedInterfaces: [
        'IPaymentProviders (GET /payments/providers)',
        'IPaymentCharge (POST /payments/charge — idempotent, internal/admin)',
        'IPaymentRefund (POST /payments/refund — compensating rollback)',
        'IPaymentLedger (GET /payments/transactions)',
      ],
      requiredInterfaces: ['IEventPublish (payment.succeeded / payment.failed / payment.refunded -> event-bus)'],
      reusedAdapters: ['ChapaSandboxAdapter', 'TelebirrSandboxAdapter', 'CardSandboxAdapter'],
      contract: 'contracts/openapi.yaml#/paths/~1api~1payments~1providers',
      database: 'SQLite (payments.db)',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PAYMENT_PORT || process.env.PORT || 3005);
  const { server } = createPaymentApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[payment-adapter] listening on http://localhost:${port}`);
  });
}
