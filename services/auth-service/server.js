import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  requireAuth,
  requireRole,
  isInternalRequest,
} from '../../shared/auth-middleware.js';
import { createEventPublisher } from '../../shared/event-client.js';

/**
 * AUTH-SERVICE COMPONENT (Port 3001)
 * Reusable Authentication & Role-Based Access Control (RBAC) component.
 * Roles: `customer`, `admin`.
 * Reused built-in components: node:crypto (scrypt + HMAC-SHA256), node:sqlite.
 */
export function createAuthApp(options = {}) {
  const logger = createLogger('auth-service');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'auth.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const publishEvent = options.publishEvent || createEventPublisher('auth-service');

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL
    );
  `);

  function sanitizeUser(row) {
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      phone: row.phone,
      role: row.role,
      createdAt: row.created_at,
    };
  }

  function ensureDefaultAccounts() {
    const admin = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@abyssiniamart.et');
    if (!admin) {
      db.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, phone, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        'usr-admin-001',
        'admin@abyssiniamart.et',
        hashPassword('Admin@123'),
        'Selamawit Bekele (Admin)',
        '+251911000001',
        'admin',
        '2026-10-01T08:00:00.000Z'
      );
    }

    const demoCustomer = db.prepare('SELECT id FROM users WHERE email = ?').get('customer@abyssiniamart.et');
    if (!demoCustomer) {
      db.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, phone, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        'usr-cust-001',
        'customer@abyssiniamart.et',
        hashPassword('Customer@123'),
        'Dawit Tesfaye',
        '+251911000101',
        'customer',
        '2026-10-05T10:30:00.000Z'
      );
    }
  }

  ensureDefaultAccounts();

  const router = createRouter();

  router.post('/auth/register', async ({ body, correlationId }) => {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.fullName || '').trim();
    const phone = String(body.phone || '').trim();

    if (!email || !email.includes('@')) {
      throw new HttpError(400, 'Please provide a valid email address', 'VALIDATION_ERROR');
    }
    if (password.length < 6) {
      throw new HttpError(400, 'Password must be at least 6 characters', 'VALIDATION_ERROR');
    }
    if (!fullName) {
      throw new HttpError(400, 'Full name is required', 'VALIDATION_ERROR');
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
    }

    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, phone, role, created_at)
      VALUES (?, ?, ?, ?, ?, 'customer', ?)
    `).run(id, email, passwordHash, fullName, phone, now);

    const user = { id, email, fullName, phone, role: 'customer', createdAt: now };
    const token = signJwt({ sub: id, email, fullName, role: 'customer' });

    await publishEvent('user.registered', { userId: id, email, fullName }, correlationId);

    return { status: 201, body: { user, token } };
  });

  router.post('/auth/login', async ({ body }) => {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      throw new HttpError(400, 'Email and password are required', 'VALIDATION_ERROR');
    }

    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const user = sanitizeUser(row);
    const token = signJwt({ sub: user.id, email: user.email, fullName: user.fullName, role: user.role });

    return { status: 200, body: { user, token } };
  });

  router.get('/auth/me', async ({ headers }) => {
    const claims = requireAuth(headers);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(claims.sub);
    if (!row) throw new HttpError(404, 'User not found', 'NOT_FOUND');
    return { body: { user: sanitizeUser(row) } };
  });

  router.get('/auth/users', async ({ headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
    return { body: { users: rows.map(sanitizeUser), total: rows.length } };
  });

  router.post('/auth/seed-user', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const email = String(body.email || '').trim().toLowerCase();
    const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (existing) return { body: { user: sanitizeUser(existing), created: false } };
    const id = body.id || `usr-${crypto.randomUUID().slice(0, 8)}`;
    const now = body.createdAt || new Date().toISOString();
    const role = body.role === 'admin' ? 'admin' : 'customer';
    db.prepare(`
      INSERT INTO users (id, email, password_hash, full_name, phone, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, email, hashPassword(body.password || 'Customer@123'), body.fullName || 'Synthetic User', body.phone || '', role, now);
    return { status: 201, body: { user: { id, email, fullName: body.fullName, phone: body.phone, role, createdAt: now }, created: true } };
  });

  const server = createServiceServer({
    name: 'auth-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Authentication & Role-Based Access Control (customer, admin)',
      providedInterfaces: [
        'IAuthRegister (POST /auth/register)',
        'IAuthLogin (POST /auth/login)',
        'IAuthProfile (GET /auth/me)',
        'IUserDirectory (GET /auth/users)',
      ],
      requiredInterfaces: ['IEventPublish (user.registered -> event-bus)'],
      contract: 'contracts/openapi.yaml#/paths/~1api~1auth',
      database: 'SQLite (auth.db)',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.AUTH_PORT || process.env.PORT || 3001);
  const { server } = createAuthApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[auth-service] listening on http://localhost:${port}`);
  });
}
