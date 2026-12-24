import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationApp } from '../../services/notification-service/server.js';
import { getInternalApiKey, signJwt } from '../../shared/auth-middleware.js';

async function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('notification-service consumes order.placed event and manages unread state', async () => {
  const { server, close } = createNotificationApp({ dbPath: ':memory:' });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  const custToken = signJwt({ sub: 'u-cust-9', email: 'selam@example.et', role: 'customer' });

  try {
    const consume = await fetch(`${base}/events/consume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': getInternalApiKey() },
      body: JSON.stringify({
        eventType: 'order.placed',
        source: 'order-service',
        timestamp: new Date().toISOString(),
        payload: {
          orderNumber: 'ABM-2026-99999',
          trackingCode: 'TRK-TEST-99',
          userId: 'u-cust-9',
          customerEmail: 'selam@example.et',
          totalEtb: 4500,
          itemCount: 2,
        },
      }),
    });
    assert.equal(consume.status, 202);
    const cJson = await consume.json();
    assert.equal(cJson.notificationsCreated, 4); // in_app + email + sms + admin alert

    const inbox = await (await fetch(`${base}/notifications`, {
      headers: { Authorization: `Bearer ${custToken}` },
    })).json();
    assert.equal(inbox.unreadCount, 1);
    assert.match(inbox.notifications[0].title, /ABM-2026-99999/);

    await fetch(`${base}/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
    });
    const after = await (await fetch(`${base}/notifications`, {
      headers: { Authorization: `Bearer ${custToken}` },
    })).json();
    assert.equal(after.unreadCount, 0);
  } finally {
    server.close();
    close();
  }
});
