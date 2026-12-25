import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatalogApp } from '../services/catalog-service/server.js';
import { createOrderApp } from '../services/order-service/server.js';
import { createPaymentApp } from '../services/payment-adapter/server.js';
import { generateCsv } from '../shared/csv-writer.js';
import { generateXlsxWorkbook } from '../shared/xlsx-writer.js';

/**
 * Offline batch export utility: exports synthetic datasets from isolated component SQLite
 * databases directly into analytics/data/ so the Python / Google Colab notebook (and Power BI)
 * can consume them without manual HTTP pagination. (Live admin CSV/PDF/XLSX exports go through
 * report-service REST endpoints.)
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'analytics', 'data');
const DATA_DIR = path.join(ROOT, 'data');

fs.mkdirSync(OUT_DIR, { recursive: true });

// Fail fast with an actionable message if databases have not been initialized/seeded yet
const requiredDbs = ['catalog.db', 'orders.db', 'payments.db'];
const missingDbs = requiredDbs.filter((f) => !fs.existsSync(path.join(DATA_DIR, f)));
if (missingDbs.length > 0) {
  console.error(
    `[export] Missing database file(s) in ${DATA_DIR}: ${missingDbs.join(', ')}.\n` +
      `         Start the platform once (npm start / start.bat) or run scripts/seed-data.mjs first so empty datasets are not written.`
  );
  process.exit(1);
}

let orders = [];
let orderItems = [];
let payments = [];
let products = [];

{
  const cat = createCatalogApp({ dataDir: DATA_DIR });
  const ord = createOrderApp({ dataDir: DATA_DIR });
  const pay = createPaymentApp({ dataDir: DATA_DIR });

  products = cat.db.prepare('SELECT * FROM products WHERE active = 1').all().map((p) => ({
    product_id: p.id, sku: p.sku, name: p.name, category: p.category,
    price_etb: Number(p.price_etb), stock: Number(p.stock), rating: Number(p.rating),
  }));

  const rawOrders = ord.db.prepare('SELECT * FROM orders ORDER BY created_at ASC').all();
  orders = rawOrders.map((o) => {
    const items = JSON.parse(o.items_json);
    for (const i of items) {
      orderItems.push({
        order_number: o.order_number,
        order_date: String(o.created_at).slice(0, 10),
        status: o.status,
        city: o.shipping_city,
        product_id: i.productId,
        product_name: i.name,
        category: i.category,
        quantity: Number(i.quantity),
        unit_price_etb: Number(i.unitPriceEtb),
        line_total_etb: Number(i.lineTotalEtb),
      });
    }
    return {
      order_number: o.order_number,
      tracking_code: o.tracking_code,
      order_date: String(o.created_at).slice(0, 10),
      customer_city: o.shipping_city,
      status: o.status,
      payment_provider: o.payment_provider,
      item_count: items.reduce((s, x) => s + Number(x.quantity), 0),
      subtotal_etb: Number(o.subtotal_etb),
      shipping_etb: Number(o.shipping_etb),
      tax_etb: Number(o.tax_etb),
      total_etb: Number(o.total_etb),
    };
  });

  payments = pay.db.prepare('SELECT * FROM transactions ORDER BY created_at ASC').all().map((t) => ({
    transaction_id: t.id,
    order_number: t.order_number,
    provider: t.provider,
    reference: t.reference,
    amount_etb: Number(t.amount_etb),
    status: t.status,
    failure_reason: t.failure_reason || '',
    payment_date: String(t.created_at).slice(0, 10),
  }));

  cat.close();
  ord.close();
  pay.close();
}

fs.writeFileSync(
  path.join(OUT_DIR, 'orders.csv'),
  generateCsv(
    ['order_number', 'tracking_code', 'order_date', 'customer_city', 'status', 'payment_provider', 'item_count', 'subtotal_etb', 'shipping_etb', 'tax_etb', 'total_etb'].map((k) => ({ key: k, label: k })),
    orders
  )
);
fs.writeFileSync(
  path.join(OUT_DIR, 'order_items.csv'),
  generateCsv(
    ['order_number', 'order_date', 'status', 'city', 'product_id', 'product_name', 'category', 'quantity', 'unit_price_etb', 'line_total_etb'].map((k) => ({ key: k, label: k })),
    orderItems
  )
);
fs.writeFileSync(
  path.join(OUT_DIR, 'payments.csv'),
  generateCsv(
    ['transaction_id', 'order_number', 'provider', 'reference', 'amount_etb', 'status', 'failure_reason', 'payment_date'].map((k) => ({ key: k, label: k })),
    payments
  )
);
fs.writeFileSync(
  path.join(OUT_DIR, 'products.csv'),
  generateCsv(
    ['product_id', 'sku', 'name', 'category', 'price_etb', 'stock', 'rating'].map((k) => ({ key: k, label: k })),
    products
  )
);

const xlsx = generateXlsxWorkbook([
  { name: 'Orders', columns: Object.keys(orders[0] || { order_number: '' }).map((k) => ({ key: k, label: k, width: 18 })), rows: orders },
  { name: 'OrderItems', columns: Object.keys(orderItems[0] || { order_number: '' }).map((k) => ({ key: k, label: k, width: 20 })), rows: orderItems },
  { name: 'Payments', columns: Object.keys(payments[0] || { transaction_id: '' }).map((k) => ({ key: k, label: k, width: 18 })), rows: payments },
  { name: 'Products', columns: Object.keys(products[0] || { product_id: '' }).map((k) => ({ key: k, label: k, width: 22 })), rows: products },
]);
fs.writeFileSync(path.join(OUT_DIR, 'abyssiniamart_sales_dataset.xlsx'), xlsx);

console.log(`[export] Exported ${orders.length} orders, ${orderItems.length} items, ${payments.length} payments, ${products.length} products to analytics/data/`);
