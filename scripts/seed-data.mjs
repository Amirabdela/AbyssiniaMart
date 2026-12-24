import { callService } from '../shared/service-client.js';

/**
 * Deterministic Synthetic Data Seeder (NO real personal data!).
 * Seeds 6 synthetic Ethiopian customers, 60 historical orders over the last 45 days,
 * and matching sandbox payment transactions (including ~10% simulated failures).
 */
const AUTH_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const CATALOG_URL = process.env.CATALOG_SERVICE_URL || 'http://localhost:3002';
const ORDER_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3004';
const PAYMENT_URL = process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005';

// Deterministic pseudo-random generator so reports & Colab outputs stay reproducible
let seed = 5107;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}

const SYNTHETIC_CUSTOMERS = [
  { id: 'usr-cust-001', fullName: 'Dawit Tesfaye', email: 'customer@abyssiniamart.et', phone: '+251911000101', city: 'Addis Ababa', address: 'Bole Medhanialem, House 14' },
  { id: 'usr-cust-002', fullName: 'Mekdes Alemu', email: 'mekdes.demo@example.et', phone: '+251911000102', city: 'Addis Ababa', address: 'Kazanchis, Block 7' },
  { id: 'usr-cust-003', fullName: 'Yonas Girma', email: 'yonas.demo@example.et', phone: '+251911000103', city: 'Adama', address: 'Kebele 04, Main Avenue' },
  { id: 'usr-cust-004', fullName: 'Hanna Bekele', email: 'hanna.demo@example.et', phone: '+251911000104', city: 'Bahir Dar', address: 'Tana Sub-City, Street 12' },
  { id: 'usr-cust-005', fullName: 'Bereket Tadesse', email: 'bereket.demo@example.et', phone: '+251911000105', city: 'Hawassa', address: 'Piassa Area, Building 3' },
  { id: 'usr-cust-006', fullName: 'Tigist Hailu', email: 'tigist.demo@example.et', phone: '+251911000106', city: 'Dire Dawa', address: 'Kezira, Lane 9' },
];

const PROVIDERS = ['chapa-sandbox', 'chapa-sandbox', 'telebirr-sandbox', 'telebirr-sandbox', 'card-sandbox'];
const STATUSES = ['DELIVERED', 'DELIVERED', 'DELIVERED', 'SHIPPED', 'PROCESSING', 'PAID', 'CANCELLED'];

async function seedAll() {
  // Check if already seeded
  const existingOrders = await callService(ORDER_URL, '/orders', { internal: true });
  if ((existingOrders.orders || []).length >= 20) {
    console.log(`[seed] Synthetic dataset already present (${existingOrders.orders.length} orders). Skipping.`);
    return;
  }

  for (const c of SYNTHETIC_CUSTOMERS) {
    await callService(AUTH_URL, '/auth/seed-user', {
      method: 'POST',
      internal: true,
      body: { ...c, role: 'customer', password: 'Customer@123' },
    });
  }

  const catalogRes = await callService(CATALOG_URL, '/catalog/products');
  const products = catalogRes.products || [];
  if (products.length === 0) {
    console.warn('[seed] Catalog empty — skipping order seed.');
    return;
  }

  const orders = [];
  const transactions = [];
  const baseNow = Date.now();

  for (let i = 0; i < 58; i++) {
    const seq = 10001 + i;
    const customer = i === 0 ? SYNTHETIC_CUSTOMERS[0] : pick(SYNTHETIC_CUSTOMERS);
    const daysAgo = i === 0 ? 1 : Math.floor(rand() * 44) + 1;
    const createdAt = new Date(baseNow - daysAgo * 86400000 - Math.floor(rand() * 36000000)).toISOString();
    const provider = i === 0 ? 'chapa-sandbox' : pick(PROVIDERS);
    const status = i === 0 ? 'SHIPPED' : pick(STATUSES);
    const orderNumber = `ABM-2026-${seq}`;
    const trackingCode = i === 0 ? 'TRK-DEMO-001' : `TRK-SBX-${String(seq).slice(-4)}`;
    const payRef = `${provider === 'chapa-sandbox' ? 'CHAPA' : provider === 'telebirr-sandbox' ? 'TB' : 'CARD'}-SEED-${seq}`;

    const itemCount = 1 + Math.floor(rand() * 3);
    const chosen = new Set();
    const items = [];
    for (let j = 0; j < itemCount; j++) {
      const p = pick(products);
      if (chosen.has(p.id)) continue;
      chosen.add(p.id);
      const qty = p.priceEtb > 20000 ? 1 : 1 + Math.floor(rand() * 2);
      items.push({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        unitPriceEtb: p.priceEtb,
        quantity: qty,
        lineTotalEtb: Number((p.priceEtb * qty).toFixed(2)),
      });
    }

    const subtotalEtb = Number(items.reduce((s, it) => s + it.lineTotalEtb, 0).toFixed(2));
    const shippingEtb = subtotalEtb >= 5000 ? 0 : 180;
    const taxEtb = Number((subtotalEtb * 0.15).toFixed(2));
    const totalEtb = Number((subtotalEtb + shippingEtb + taxEtb).toFixed(2));

    const history = [{ status: 'PENDING', note: 'Order created at checkout', timestamp: createdAt }];
    const progression = status === 'CANCELLED' ? ['PAID', 'CANCELLED'] : ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
    const stopAt = status === 'CANCELLED' ? 1 : progression.indexOf(status);
    for (let s = 0; s <= stopAt; s++) {
      const ts = new Date(new Date(createdAt).getTime() + (s + 1) * 3600000 * 6).toISOString();
      history.push({
        status: progression[s],
        note:
          progression[s] === 'PAID'
            ? `Sandbox payment confirmed via ${provider}`
            : progression[s] === 'PROCESSING'
            ? 'Items packed at Addis Ababa fulfillment hub'
            : progression[s] === 'SHIPPED'
            ? `Dispatched via courier to ${customer.city}`
            : progression[s] === 'DELIVERED'
            ? `Signed and delivered in ${customer.city}`
            : 'Order cancelled at customer request',
        timestamp: ts,
      });
    }

    orders.push({
      id: `ord-seed-${seq}`,
      orderNumber,
      trackingCode,
      userId: customer.id,
      customerName: customer.fullName,
      customerEmail: customer.email,
      shippingAddress: customer.address,
      shippingCity: customer.city,
      status,
      subtotalEtb,
      shippingEtb,
      taxEtb,
      totalEtb,
      paymentProvider: provider,
      paymentReference: payRef,
      items,
      history,
      createdAt,
      updatedAt: history[history.length - 1].timestamp,
    });

    transactions.push({
      id: `pay-seed-${seq}`,
      orderNumber,
      provider,
      reference: payRef,
      amountEtb: totalEtb,
      status: 'SUCCEEDED',
      customerEmail: customer.email,
      createdAt,
    });
  }

  // Add 7 simulated declined sandbox attempts so payment success-rate analysis is realistic (~89%)
  for (let d = 0; d < 7; d++) {
    const provider = PROVIDERS[d % PROVIDERS.length];
    const customer = SYNTHETIC_CUSTOMERS[d % SYNTHETIC_CUSTOMERS.length];
    transactions.push({
      id: `pay-fail-${d + 1}`,
      orderNumber: `ABM-2026-DECL-${d + 1}`,
      provider,
      reference: `DECL-SBX-${100 + d}`,
      amountEtb: Math.round(1200 + rand() * 9500),
      status: 'FAILED',
      customerEmail: customer.email,
      failureReason: provider === 'telebirr-sandbox' ? 'USSD prompt cancelled (simulated)' : 'Insufficient sandbox balance (simulated)',
      createdAt: new Date(baseNow - (d * 5 + 2) * 86400000).toISOString(),
    });
  }

  await callService(ORDER_URL, '/orders/seed', { method: 'POST', internal: true, body: { orders } });
  await callService(PAYMENT_URL, '/payments/seed', { method: 'POST', internal: true, body: { transactions } });
  console.log(`[seed] Seeded ${SYNTHETIC_CUSTOMERS.length} synthetic users, ${orders.length} orders, and ${transactions.length} sandbox payment transactions.`);
}

seedAll().catch((err) => {
  console.error('[seed] Failed:', err.message);
  process.exit(1);
});
