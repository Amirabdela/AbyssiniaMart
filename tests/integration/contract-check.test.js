import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function extractOpenApiPaths(yamlText) {
  const paths = new Set();
  let inPaths = false;
  for (const rawLine of yamlText.split(/\r?\n/)) {
    if (/^paths:\s*$/.test(rawLine)) { inPaths = true; continue; }
    if (inPaths && /^[A-Za-z]/.test(rawLine)) break;
    if (inPaths) {
      const m = rawLine.match(/^  (\/[^:\s]+):\s*$/);
      if (m) paths.add(m[1]);
    }
  }
  return paths;
}

function extractServiceRoutes() {
  const servicesDir = path.join(ROOT, 'services');
  const discovered = [];
  for (const entry of fs.readdirSync(servicesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const srvFile = path.join(servicesDir, entry.name, 'server.js');
    if (!fs.existsSync(srvFile)) continue;
    const src = fs.readFileSync(srvFile, 'utf8');
    const regex = /router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g;
    let match;
    while ((match = regex.exec(src)) !== null) {
      const method = match[1].toUpperCase();
      const rawRoute = match[2];
      // Convert Express-style :param to OpenAPI {param} and prefix /api for backend services
      const oaPath = rawRoute.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
      const fullPath =
        rawRoute.startsWith('/api/') || rawRoute === '/events/consume'
          ? oaPath
          : `/api${oaPath}`;
      discovered.push({ service: entry.name, method, path: fullPath });
    }
  }
  return discovered;
}

test('OpenAPI 3.1 contract covers 100% of implemented service routes and required sections', () => {
  const openapi = fs.readFileSync(path.join(ROOT, 'contracts/openapi.yaml'), 'utf8');
  assert.match(openapi, /^openapi:\s*3\.1\.0/m);
  assert.match(openapi, /^info:/m);
  assert.match(openapi, /^components:/m);
  assert.match(openapi, /InternalServiceKey:/);

  const documentedPaths = extractOpenApiPaths(openapi);
  const serviceRoutes = extractServiceRoutes();
  assert.ok(documentedPaths.size >= 35, `Expected comprehensive OpenAPI paths, found ${documentedPaths.size}`);

  for (const r of serviceRoutes) {
    assert.ok(
      documentedPaths.has(r.path),
      `Implemented route ${r.method} ${r.path} (${r.service}) is missing from contracts/openapi.yaml`
    );
  }
});

test('AsyncAPI 3.0 contract defines all 7 channels, matching operations, and EventEnvelope refs', () => {
  const asyncapi = fs.readFileSync(path.join(ROOT, 'contracts/asyncapi.yaml'), 'utf8');
  assert.match(asyncapi, /^asyncapi:\s*3\.0\.0/m);
  const channels = [
    ['orderPlaced', 'order.placed'],
    ['orderStatusChanged', 'order.status_changed'],
    ['paymentSucceeded', 'payment.succeeded'],
    ['paymentFailed', 'payment.failed'],
    ['paymentRefunded', 'payment.refunded'],
    ['stockLow', 'stock.low'],
    ['userRegistered', 'user.registered'],
  ];
  for (const [key, addr] of channels) {
    assert.ok(asyncapi.includes(`address: ${addr}`), `Missing AsyncAPI channel address: ${addr}`);
    assert.ok(asyncapi.includes(`channel: { $ref: '#/channels/${key}' }`), `Missing AsyncAPI operation ref for channel: ${key}`);
  }
  assert.ok(asyncapi.includes("$ref: '#/components/schemas/EventEnvelope'"), 'Messages must reference EventEnvelope schema');
  assert.ok(!asyncapi.includes('components:\n  channels:'), 'Should not include redundant components.channels self-alias');
});
