import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SERVICES = [
  { name: 'event-bus', script: 'services/event-bus/server.js', port: 3008 },
  { name: 'auth-service', script: 'services/auth-service/server.js', port: 3001 },
  { name: 'catalog-service', script: 'services/catalog-service/server.js', port: 3002 },
  { name: 'order-service', script: 'services/order-service/server.js', port: 3004 },
  { name: 'payment-adapter', script: 'services/payment-adapter/server.js', port: 3005 },
  { name: 'notification-service', script: 'services/notification-service/server.js', port: 3006 },
  { name: 'cart-service', script: 'services/cart-service/server.js', port: 3003 },
  { name: 'report-service', script: 'services/report-service/server.js', port: 3007 },
  { name: 'api-gateway', script: 'services/api-gateway/server.js', port: 3000 },
];

const children = [];

function shutdown() {
  console.log('\n[launcher] Shutting down all AbyssiniaMart components...');
  for (const child of children) {
    try { child.kill('SIGTERM'); } catch {}
  }
  setTimeout(() => process.exit(0), 400);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function waitForHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://localhost:${port}/health`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function main() {
  const dataDir = path.join(ROOT, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  console.log('================================================================');
  console.log('  AbyssiniaMart E-Commerce Platform — Starting 9 Components');
  console.log('================================================================');

  const env = {
    ...process.env,
    DATA_DIR: dataDir,
    NODE_NO_WARNINGS: '1',
    AUTH_SERVICE_URL: 'http://localhost:3001',
    CATALOG_SERVICE_URL: 'http://localhost:3002',
    CART_SERVICE_URL: 'http://localhost:3003',
    ORDER_SERVICE_URL: 'http://localhost:3004',
    PAYMENT_SERVICE_URL: 'http://localhost:3005',
    NOTIFICATION_SERVICE_URL: 'http://localhost:3006',
    REPORT_SERVICE_URL: 'http://localhost:3007',
    EVENT_BUS_URL: 'http://localhost:3008',
  };

  for (const svc of SERVICES) {
    const child = spawn(process.execPath, [path.join(ROOT, svc.script)], {
      cwd: ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (d) => {
      const line = d.toString().trim();
      if (line && !line.includes('"http_request"')) console.log(`  ${line}`);
    });
    child.stderr.on('data', (d) => {
      const line = d.toString().trim();
      if (line && !line.includes('ExperimentalWarning')) console.error(`  [${svc.name}:ERR] ${line}`);
    });
    children.push(child);
  }

  let allOk = true;
  for (const svc of SERVICES) {
    const ok = await waitForHealth(svc.port);
    console.log(`  ${ok ? '[OK]' : '[FAIL]'} ${svc.name.padEnd(22)} -> http://localhost:${svc.port}`);
    if (!ok) allOk = false;
  }

  if (!allOk) {
    console.error('[launcher] One or more services failed to start.');
    shutdown();
    return;
  }

  // Run idempotent synthetic seed on boot
  const seeder = spawn(process.execPath, [path.join(ROOT, 'scripts/seed-data.mjs')], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
  });
  await new Promise((resolve) => seeder.on('exit', resolve));

  console.log('\n----------------------------------------------------------------');
  console.log('  LIVE STOREFRONT : http://localhost:3000');
  console.log('  API EXPLORER    : http://localhost:3000/api-docs');
  console.log('  SYSTEM HEALTH   : http://localhost:3000/api/system/status');
  console.log('  ADMIN LOGIN     : admin@abyssiniamart.et / Admin@123');
  console.log('  CUSTOMER LOGIN  : customer@abyssiniamart.et / Customer@123');
  console.log('  Press Ctrl+C to stop all services.');
  console.log('----------------------------------------------------------------\n');
}

main();
