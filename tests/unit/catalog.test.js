import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogApp } from '../../services/catalog-service/server.js';
import { signJwt, getInternalApiKey } from '../../shared/auth-middleware.js';

async function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

test('catalog-service search, filters, admin CRUD, and atomic stock reserve/release', async () => {
  const events = [];
  const { server, close } = createCatalogApp({
    dbPath: ':memory:',
    publishEvent: async (type, payload) => { events.push({ type, payload }); },
  });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  const adminToken = signJwt({ sub: 'admin-1', role: 'admin' });
  const internalHeaders = { 'Content-Type': 'application/json', 'X-Internal-Key': getInternalApiKey() };

  try {
    // Search coffee
    const search = await fetch(`${base}/catalog/products?q=yirgacheffe`);
    assert.equal(search.status, 200);
    const sJson = await search.json();
    assert.equal(sJson.products.length, 1);
    assert.match(sJson.products[0].name, /Yirgacheffe/i);

    // Admin creates product with low stock=6
    const created = await fetch(`${base}/catalog/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ sku: 'TST-001', name: 'Test Honey Jar', category: 'Coffee & Spices', priceEtb: 900, stock: 6 }),
    });
    assert.equal(created.status, 201);
    const prod = (await created.json()).product;

    // Reserve 2 units -> remaining 4 triggers stock.low event!
    const resv = await fetch(`${base}/catalog/inventory/reserve`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ items: [{ productId: prod.id, quantity: 2 }] }),
    });
    assert.equal(resv.status, 200);
    assert.equal(events.some((e) => e.type === 'stock.low' && e.payload.productId === prod.id), true);

    // Reserving more than available fails cleanly with 409
    const fail = await fetch(`${base}/catalog/inventory/reserve`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ items: [{ productId: prod.id, quantity: 99 }] }),
    });
    assert.equal(fail.status, 409);

    // Release restores stock back to 6
    const rel = await fetch(`${base}/catalog/inventory/release`, {
      method: 'POST',
      headers: internalHeaders,
      body: JSON.stringify({ items: [{ productId: prod.id, quantity: 2 }] }),
    });
    assert.equal(rel.status, 200);
    const after = await (await fetch(`${base}/catalog/products/${prod.id}`)).json();
    assert.equal(after.product.stock, 6);

    // PUT updates SKU and rejects non-finite/negative price
    const skuUpdate = await fetch(`${base}/catalog/products/${prod.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ sku: 'TST-001-REV2', priceEtb: 950 }),
    });
    assert.equal(skuUpdate.status, 200);
    assert.equal((await skuUpdate.json()).product.sku, 'TST-001-REV2');

    const badPrice = await fetch(`${base}/catalog/products/${prod.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ priceEtb: 'not-a-number' }),
    });
    assert.equal(badPrice.status, 400);
  } finally {
    server.close();
    close();
  }
});
