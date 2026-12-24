import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signJwt, verifyJwt } from '../../shared/auth-middleware.js';
import { createAuthApp } from '../../services/auth-service/server.js';

async function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

test('password hashing uses scrypt with random salt and verifies accurately', () => {
  const h1 = hashPassword('Secret@123');
  const h2 = hashPassword('Secret@123');
  assert.notEqual(h1, h2, 'Random salt must produce distinct hashes');
  assert.equal(verifyPassword('Secret@123', h1), true);
  assert.equal(verifyPassword('WrongPass', h1), false);
});

test('JWT signing, verification, and tamper rejection', () => {
  const token = signJwt({ sub: 'u-1', role: 'customer' }, 60);
  const claims = verifyJwt(token);
  assert.equal(claims.sub, 'u-1');
  assert.equal(claims.role, 'customer');

  const tampered = token.slice(0, -3) + 'abc';
  assert.throws(() => verifyJwt(tampered), /Invalid token signature/);
});

test('auth-service register, login, duplicate conflict, and RBAC enforcement', async () => {
  const emitted = [];
  const { server, close } = createAuthApp({
    dbPath: ':memory:',
    publishEvent: async (type, payload) => { emitted.push({ type, payload }); },
  });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;

  try {
    // Register customer
    const reg = await fetch(`${base}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@aastu.et', password: 'Password123', fullName: 'Test Student' }),
    });
    assert.equal(reg.status, 201);
    const regJson = await reg.json();
    assert.equal(regJson.user.role, 'customer');
    assert.ok(regJson.token);
    assert.equal(emitted[0].type, 'user.registered');

    // Duplicate email rejected
    const dup = await fetch(`${base}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@aastu.et', password: 'Password123', fullName: 'Duplicate' }),
    });
    assert.equal(dup.status, 409);

    // Customer cannot list all users (admin RBAC)
    const forbid = await fetch(`${base}/auth/users`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(forbid.status, 403);

    // Admin login works & can list users
    const adm = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@abyssiniamart.et', password: 'Admin@123' }),
    });
    assert.equal(adm.status, 200);
    const admJson = await adm.json();
    assert.equal(admJson.user.role, 'admin');

    const users = await fetch(`${base}/auth/users`, {
      headers: { Authorization: `Bearer ${admJson.token}` },
    });
    assert.equal(users.status, 200);
    const usersJson = await users.json();
    assert.ok(usersJson.total >= 3);
  } finally {
    server.close();
    close();
  }
});
