import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

test('OpenAPI 3.1 contract exists and declares all required P2 component endpoints', () => {
  const openapi = fs.readFileSync(path.join(ROOT, 'contracts/openapi.yaml'), 'utf8');
  assert.match(openapi, /openapi:\s*3\.1\.0/);
  const requiredPaths = [
    '/api/system/status:',
    '/api/auth/register:',
    '/api/auth/login:',
    '/api/catalog/products:',
    '/api/cart/checkout:',
    '/api/orders/track/{trackingCode}:',
    '/api/payments/charge:',
    '/api/notifications:',
    '/api/reports/sales:',
    '/api/reports/export/pdf:',
    '/api/reports/export/excel:',
    '/api/events/log:',
  ];
  for (const p of requiredPaths) {
    assert.ok(openapi.includes(p), `Missing OpenAPI contract path: ${p}`);
  }
});

test('AsyncAPI 3.0 contract documents all domain event channels', () => {
  const asyncapi = fs.readFileSync(path.join(ROOT, 'contracts/asyncapi.yaml'), 'utf8');
  assert.match(asyncapi, /asyncapi:\s*3\.0\.0/);
  for (const evt of ['order.placed', 'order.status_changed', 'payment.succeeded', 'payment.failed', 'stock.low', 'user.registered']) {
    assert.ok(asyncapi.includes(evt), `Missing AsyncAPI event channel: ${evt}`);
  }
});
