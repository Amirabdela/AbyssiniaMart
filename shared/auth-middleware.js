import crypto from 'node:crypto';
import { HttpError } from './http.js';

/**
 * Shared security & RBAC middleware component.
 * Uses Node.js built-in `crypto` for:
 *  - scrypt password hashing with random 16-byte salt
 *  - HS256 JWT token signing and constant-time verification
 */
const DEFAULT_SECRET = 'dev-sandbox-secret-change-in-production-sweg5107';
const DEFAULT_INTERNAL_KEY = 'internal-service-token-sweg5107';
let warnedDefaultSecret = false;
let warnedDefaultInternalKey = false;

export function getJwtSecret() {
  if (!process.env.JWT_SECRET && !warnedDefaultSecret) {
    warnedDefaultSecret = true;
    console.warn('[auth-middleware] Using default sandbox JWT_SECRET. Set JWT_SECRET in production.');
  }
  return process.env.JWT_SECRET || DEFAULT_SECRET;
}

export function getInternalApiKey() {
  if (!process.env.INTERNAL_API_KEY && !warnedDefaultInternalKey) {
    warnedDefaultInternalKey = true;
    console.warn('[auth-middleware] Using default sandbox INTERNAL_API_KEY. Set INTERNAL_API_KEY in production.');
  }
  return process.env.INTERNAL_API_KEY || DEFAULT_INTERNAL_KEY;
}

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(plainPassword, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plainPassword, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signJwt(payload, expiresInSeconds = 60 * 60 * 24) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    throw new HttpError(401, 'Invalid authentication token format', 'INVALID_TOKEN');
  }
  const [header, body, sig] = parts;
  let parsedHeader;
  try {
    parsedHeader = JSON.parse(base64UrlDecode(header));
  } catch {
    throw new HttpError(401, 'Malformed token header', 'INVALID_TOKEN');
  }
  if (parsedHeader?.alg !== 'HS256') {
    throw new HttpError(401, 'Unsupported token algorithm', 'INVALID_TOKEN');
  }
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new HttpError(401, 'Invalid token signature', 'INVALID_TOKEN');
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(body));
  } catch {
    throw new HttpError(401, 'Malformed token payload', 'INVALID_TOKEN');
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) {
    throw new HttpError(401, 'Authentication token expired', 'TOKEN_EXPIRED');
  }
  return payload;
}

export function extractBearerToken(headers = {}) {
  const auth = headers.authorization || headers.Authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

export function getOptionalUser(headers = {}) {
  const token = extractBearerToken(headers);
  if (!token) return null;
  try {
    return verifyJwt(token);
  } catch {
    return null;
  }
}

export function requireAuth(headers = {}) {
  const token = extractBearerToken(headers);
  if (!token) {
    throw new HttpError(401, 'Authentication required', 'UNAUTHORIZED');
  }
  return verifyJwt(token);
}

export function requireRole(headers = {}, allowedRoles = []) {
  const user = requireAuth(headers);
  if (!allowedRoles.includes(user.role)) {
    throw new HttpError(403, `Forbidden: requires role ${allowedRoles.join(' or ')}`, 'FORBIDDEN');
  }
  return user;
}

export function isInternalRequest(headers = {}) {
  const key = String(headers['x-internal-key'] || headers['X-Internal-Key'] || '');
  const expected = getInternalApiKey();
  if (!key || !expected) return false;
  const keyBuf = Buffer.from(key);
  const expBuf = Buffer.from(expected);
  if (keyBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, expBuf);
}

export function requireAuthOrInternal(headers = {}) {
  if (isInternalRequest(headers)) {
    return { sub: 'internal-service', role: 'admin', isInternal: true };
  }
  return requireAuth(headers);
}
