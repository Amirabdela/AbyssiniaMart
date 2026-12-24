import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';

/**
 * Shared HTTP micro-framework helper (replaces heavy frameworks for clarity and zero dependencies).
 * Provides: declarative route matching with `:param`, CORS, JSON body parsing,
 * correlation ID propagation, structured error responses, and /health + /info support.
 */
export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Correlation-Id, X-Idempotency-Key, X-Internal-Key'
  );
  res.setHeader('Access-Control-Expose-Headers', 'X-Correlation-Id, Content-Disposition');
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  setCorsHeaders(res);
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

export function sendBuffer(res, status, buffer, contentType, extraHeaders = {}) {
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    ...extraHeaders,
  });
  res.end(buffer);
}

export async function readJsonBody(req, limitBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new HttpError(413, 'Request body too large', 'PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'Invalid JSON payload', 'INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function compilePattern(pattern) {
  const paramNames = [];
  const escaped = pattern
    .replace(/\/+$/, '')
    .replace(/[.+*?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z0-9_]+)/g, (_, name) => {
      paramNames.push(name);
      return '([^/]+)';
    });
  return {
    regex: new RegExp(`^${escaped || '/'}/?$`),
    paramNames,
  };
}

export function createRouter() {
  const routes = [];

  function add(method, pattern, handler) {
    const compiled = compilePattern(pattern);
    routes.push({ method: method.toUpperCase(), ...compiled, handler });
  }

  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    put: (p, h) => add('PUT', p, h),
    patch: (p, h) => add('PATCH', p, h),
    delete: (p, h) => add('DELETE', p, h),
    match(method, pathname) {
      const m = method.toUpperCase();
      for (const route of routes) {
        if (route.method !== m) continue;
        const match = pathname.match(route.regex);
        if (match) {
          const params = {};
          route.paramNames.forEach((name, idx) => {
            params[name] = decodeURIComponent(match[idx + 1]);
          });
          return { handler: route.handler, params };
        }
      }
      return null;
    },
  };
}

export function createServiceServer({ name, version = '1.0.0', router, logger, info = {}, fallback = null }) {
  const startedAt = new Date().toISOString();

  router.get('/health', async () => ({
    status: 200,
    body: {
      status: 'ok',
      service: name,
      version,
      startedAt,
      uptimeSeconds: Math.round(process.uptime()),
    },
  }));

  router.get('/info', async () => ({
    status: 200,
    body: {
      component: name,
      version,
      startedAt,
      ...info,
    },
  }));

  return http.createServer(async (req, res) => {
    const correlationId = req.headers['x-correlation-id'] || crypto.randomUUID();
    res.setHeader('X-Correlation-Id', correlationId);

    if (req.method === 'OPTIONS') {
      setCorsHeaders(res);
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const query = Object.fromEntries(url.searchParams.entries());
    const startMs = Date.now();

    try {
      const matched = router.match(req.method, url.pathname);
      if (!matched) {
        if (fallback) {
          await fallback(req, res, url, correlationId);
          return;
        }
        throw new HttpError(404, `Route not found: ${req.method} ${url.pathname}`, 'NOT_FOUND');
      }

      const needsBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes((req.method || '').toUpperCase());
      const body = needsBody ? await readJsonBody(req) : {};
      const result = await matched.handler({
        req,
        res,
        url,
        pathname: url.pathname,
        params: matched.params,
        query,
        body,
        headers: req.headers,
        correlationId,
      });

      if (res.writableEnded) return;

      if (result && result.buffer) {
        sendBuffer(
          res,
          result.status || 200,
          result.buffer,
          result.contentType || 'application/octet-stream',
          result.headers || {}
        );
      } else {
        sendJson(res, result?.status || 200, result?.body ?? result ?? {}, result?.headers || {});
      }

      if (logger && url.pathname !== '/health') {
        logger.info('http_request', {
          method: req.method,
          path: url.pathname,
          status: result?.status || 200,
          durationMs: Date.now() - startMs,
          correlationId,
        });
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const payload = {
        error: {
          code: err instanceof HttpError ? err.code : 'INTERNAL_ERROR',
          message: err.message || 'Internal server error',
          ...(err instanceof HttpError && err.details ? { details: err.details } : {}),
        },
        service: name,
        correlationId,
      };
      if (logger && status >= 500) {
        logger.error('http_error', {
          method: req.method,
          path: url.pathname,
          status,
          error: err.message,
          stack: err.stack,
          correlationId,
        });
      }
      if (!res.writableEnded) {
        sendJson(res, status, payload);
      }
    }
  });
}
