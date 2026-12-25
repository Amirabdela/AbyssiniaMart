import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRouter, createServiceServer, sendJson } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';

/**
 * API-GATEWAY COMPONENT (Port 3000)
 * Single entry point & Composition Root:
 *  - Serves the modern responsive SPA frontend (public/)
 *  - Serves OpenAPI & AsyncAPI contracts (/contracts/*) & interactive API Explorer (/api-docs)
 *  - Proxies /api/<domain>/* to the corresponding independent microservice
 *  - Aggregates live health & provided/required interfaces at GET /api/system/status
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const CONTRACTS_DIR = path.resolve(__dirname, '../../contracts');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

export function createGatewayApp(options = {}) {
  const logger = createLogger('api-gateway');

  const services = [
    { prefix: '/api/auth', name: 'auth-service', target: options.authUrl || process.env.AUTH_SERVICE_URL || 'http://localhost:3001' },
    { prefix: '/api/catalog', name: 'catalog-service', target: options.catalogUrl || process.env.CATALOG_SERVICE_URL || 'http://localhost:3002' },
    { prefix: '/api/cart', name: 'cart-service', target: options.cartUrl || process.env.CART_SERVICE_URL || 'http://localhost:3003' },
    { prefix: '/api/orders', name: 'order-service', target: options.orderUrl || process.env.ORDER_SERVICE_URL || 'http://localhost:3004' },
    { prefix: '/api/payments', name: 'payment-adapter', target: options.paymentUrl || process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005' },
    { prefix: '/api/notifications', name: 'notification-service', target: options.notificationUrl || process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006' },
    { prefix: '/api/reports', name: 'report-service', target: options.reportUrl || process.env.REPORT_SERVICE_URL || 'http://localhost:3007' },
    { prefix: '/api/events', name: 'event-bus', target: options.eventBusUrl || process.env.EVENT_BUS_URL || 'http://localhost:3008' },
  ];

  const router = createRouter();

  // Live system topology & component health aggregator
  router.get('/api/system/status', async () => {
    const results = await Promise.all(
      services.map(async (svc) => {
        const start = Date.now();
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2500);
          const [healthRes, infoRes] = await Promise.all([
            fetch(`${svc.target}/health`, { signal: controller.signal }),
            fetch(`${svc.target}/info`, { signal: controller.signal }),
          ]);
          clearTimeout(timer);
          const health = await healthRes.json();
          const info = await infoRes.json();
          return {
            name: svc.name,
            url: svc.target,
            prefix: svc.prefix,
            status: healthRes.ok ? 'healthy' : 'degraded',
            latencyMs: Date.now() - start,
            uptimeSeconds: health.uptimeSeconds ?? 0,
            role: info.role,
            providedInterfaces: info.providedInterfaces || [],
            requiredInterfaces: info.requiredInterfaces || [],
            database: info.database || 'Stateless / REST aggregator',
          };
        } catch (err) {
          return {
            name: svc.name,
            url: svc.target,
            prefix: svc.prefix,
            status: 'offline',
            latencyMs: Date.now() - start,
            error: err.message,
          };
        }
      })
    );

    const healthyCount = results.filter((r) => r.status === 'healthy').length;
    return {
      body: {
        gateway: { name: 'api-gateway', status: 'healthy', totalComponents: results.length + 1, healthyComponents: healthyCount + 1 },
        services: results,
        checkedAt: new Date().toISOString(),
      },
    };
  });

  const BLOCKED_EXTERNAL_ROUTES = [
    '/api/auth/seed-user',
    '/api/orders/seed',
    '/api/payments/seed',
    '/api/catalog/inventory/release',
    '/api/events/publish',
    '/api/events/consume',
  ];

  function isBlockedExternalRoute(pathname) {
    const normalized = pathname.replace(/\/+$/, '') || '/';
    return BLOCKED_EXTERNAL_ROUTES.includes(normalized);
  }

  function proxyRequest(req, res, targetBase, stripPrefix, correlationId) {
    const parsedTarget = new URL(targetBase);
    const strippedPath = req.url.replace(/^\/api/, '') || '/';
    const forwardHeaders = { ...req.headers };
    // Never allow external callers to spoof internal service-to-service credentials
    for (const h of Object.keys(forwardHeaders)) {
      if (h.toLowerCase() === 'x-internal-key') delete forwardHeaders[h];
    }
    const optionsReq = {
      hostname: parsedTarget.hostname,
      port: parsedTarget.port || (parsedTarget.protocol === 'https:' ? 443 : 80),
      path: stripPrefix ? strippedPath : req.url,
      method: req.method,
      headers: {
        ...forwardHeaders,
        host: parsedTarget.host,
        'x-correlation-id': correlationId,
      },
    };

    const proxyReq = http.request(optionsReq, (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, {
        ...proxyRes.headers,
        'x-correlation-id': correlationId,
        'access-control-allow-origin': '*',
      });
      proxyRes.pipe(res, { end: true });
    });

    proxyReq.on('error', (err) => {
      logger.error('proxy_error', { target: targetBase, path: req.url, error: err.message });
      if (!res.writableEnded) {
        sendJson(res, 503, {
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: `Target component (${targetBase}) is currently unreachable.`,
          },
          service: 'api-gateway',
          correlationId,
        });
      }
    });

    req.pipe(proxyReq, { end: true });
  }

  function serveStatic(res, filePath) {
    try {
      const data = fs.readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      });
      res.end(data);
      return true;
    } catch {
      return false;
    }
  }

  const server = createServiceServer({
    name: 'api-gateway',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'API Gateway, Reverse Proxy, SPA Shell & Contract Explorer Host',
      providedInterfaces: ['IGatewayProxy (/api/*)', 'ISystemHealth (GET /api/system/status)', 'IWebUI (/)', 'IOpenAPIDocs (/api-docs, /contracts/*)'],
      requiredInterfaces: services.map((s) => `${s.name} (${s.target})`),
    },
    fallback: async (req, res, url, correlationId) => {
      // 1. Block internal-only routes from public gateway access, then proxy /api/*
      if (isBlockedExternalRoute(url.pathname)) {
        sendJson(res, 403, {
          error: {
            code: 'INTERNAL_ONLY',
            message: `Route ${url.pathname} is restricted to internal service-to-service communication.`,
          },
          service: 'api-gateway',
          correlationId,
        });
        return;
      }
      for (const svc of services) {
        if (url.pathname === svc.prefix || url.pathname.startsWith(`${svc.prefix}/`)) {
          proxyRequest(req, res, svc.target, true, correlationId);
          return;
        }
      }

      // 2. Serve OpenAPI / AsyncAPI contracts
      if (url.pathname.startsWith('/contracts/')) {
        const rel = url.pathname.replace(/^\/contracts\//, '');
        const safePath = path.normalize(path.join(CONTRACTS_DIR, rel));
        if (safePath.startsWith(CONTRACTS_DIR) && serveStatic(res, safePath)) return;
      }

      // 3. Dedicated interactive API docs route
      if (url.pathname === '/api-docs' || url.pathname === '/api-docs/') {
        if (serveStatic(res, path.join(PUBLIC_DIR, 'api-docs.html'))) return;
      }

      // 4. Static assets under public/
      const cleanRel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
      const candidate = path.normalize(path.join(PUBLIC_DIR, cleanRel));
      if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        serveStatic(res, candidate);
        return;
      }

      // 5. SPA history fallback for clean frontend routes
      if (!url.pathname.startsWith('/api/') && serveStatic(res, path.join(PUBLIC_DIR, 'index.html'))) {
        return;
      }

      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: `Route not found: ${url.pathname}` }, service: 'api-gateway' });
    },
  });

  return { server };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.GATEWAY_PORT || process.env.PORT || 3000);
  const { server } = createGatewayApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[api-gateway] AbyssiniaMart live at http://localhost:${port}`);
    console.log(`[api-gateway] Interactive API Explorer: http://localhost:${port}/api-docs`);
  });
}
