import crypto from 'node:crypto';
import { getInternalApiKey } from './auth-middleware.js';

/**
 * Event publisher helper for loose, event-driven coupling.
 * Publishes domain events conforming to `contracts/asyncapi.yaml` to the event-bus component.
 * Failures are logged rather than breaking core transactions (graceful degradation).
 */
export function createEventPublisher(sourceService, eventBusUrl = process.env.EVENT_BUS_URL || 'http://localhost:3008') {
  return async function publish(eventType, payload, correlationId = crypto.randomUUID()) {
    const event = {
      eventId: crypto.randomUUID(),
      eventType,
      source: sourceService,
      timestamp: new Date().toISOString(),
      correlationId,
      version: '1.0',
      payload,
    };

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${eventBusUrl.replace(/\/+$/, '')}/events/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Correlation-Id': correlationId,
          'X-Internal-Key': getInternalApiKey(),
        },
        body: JSON.stringify(event),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`[event-client] ${sourceService} failed to publish ${eventType}: HTTP ${res.status}`);
      }
      return { published: res.ok, event };
    } catch (err) {
      console.warn(`[event-client] ${sourceService} event-bus unavailable for ${eventType}: ${err.message}`);
      return { published: false, event, error: err.message };
    }
  };
}
