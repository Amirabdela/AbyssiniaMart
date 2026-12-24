import { getInternalApiKey } from './auth-middleware.js';
import { HttpError } from './http.js';

/**
 * Shared REST client for inter-component communication.
 * Propagates correlation IDs, optional internal service key, and timeouts.
 */
export async function callService(baseUrl, path, options = {}) {
  const {
    method = 'GET',
    body = undefined,
    headers = {},
    correlationId = undefined,
    internal = false,
    timeoutMs = 8000,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (correlationId) {
    reqHeaders['X-Correlation-Id'] = correlationId;
  }
  if (internal) {
    reqHeaders['X-Internal-Key'] = getInternalApiKey();
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const message = json?.error?.message || `Upstream ${baseUrl}${path} returned HTTP ${res.status}`;
      const code = json?.error?.code || 'UPSTREAM_ERROR';
      throw new HttpError(res.status, message, code, json?.error?.details);
    }
    return json;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err.name === 'AbortError') {
      throw new HttpError(504, `Request to ${baseUrl}${path} timed out`, 'UPSTREAM_TIMEOUT');
    }
    throw new HttpError(503, `Component unreachable (${baseUrl}): ${err.message}`, 'SERVICE_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
}
