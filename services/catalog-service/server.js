import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRouter, createServiceServer, HttpError } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { isInternalRequest, requireRole } from '../../shared/auth-middleware.js';
import { createEventPublisher } from '../../shared/event-client.js';

/**
 * CATALOG-SERVICE COMPONENT (Port 3002)
 * Manages products, categories, full-text search/filtering, and atomic stock reservation.
 */
const DEFAULT_PRODUCTS = [
  {
    id: 'prd-coffee-yirg',
    sku: 'COF-YIRG-500',
    name: 'Yirgacheffe Washed Specialty Coffee (500g)',
    description: 'Single-origin Grade 1 Ethiopian Arabica beans with bright jasmine, bergamot, and citrus notes. Freshly roasted in Addis Ababa.',
    category: 'Coffee & Spices',
    priceEtb: 1250,
    stock: 48,
    imageUrl: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=600&q=80',
    rating: 4.9,
  },
  {
    id: 'prd-coffee-sidamo',
    sku: 'COF-SIDA-1KG',
    name: 'Sidamo Natural Whole Bean Coffee (1kg)',
    description: 'Sun-dried Sidamo heirloom coffee with rich berry sweetness, cocoa body, and velvety finish.',
    category: 'Coffee & Spices',
    priceEtb: 2150,
    stock: 34,
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600&q=80',
    rating: 4.8,
  },
  {
    id: 'prd-spice-berbere',
    sku: 'SPC-BERB-500',
    name: 'Organic Berbere Spice Blend (500g)',
    description: 'Traditional stone-ground blend of chili, korarima, fenugreek, garlic, and ginger crafted for rich Ethiopian stews.',
    category: 'Coffee & Spices',
    priceEtb: 680,
    stock: 62,
    imageUrl: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80',
    rating: 4.7,
  },
  {
    id: 'prd-elec-laptop',
    sku: 'ELC-LP14-I7',
    name: 'NovaBook 14" Ultrabook (16GB / 512GB SSD)',
    description: 'Lightweight aluminum laptop ideal for Software Engineering students, featuring 12-hour battery and Full HD IPS display.',
    category: 'Electronics',
    priceEtb: 68500,
    stock: 9,
    imageUrl: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600&q=80',
    rating: 4.8,
  },
  {
    id: 'prd-elec-headset',
    sku: 'ELC-AUD-ANC',
    name: 'SoundPulse Wireless ANC Headphones',
    description: 'Over-ear active noise-cancelling headphones with 35-hour battery life, multipoint Bluetooth 5.3, and crisp mic.',
    category: 'Electronics',
    priceEtb: 8900,
    stock: 21,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80',
    rating: 4.6,
  },
  {
    id: 'prd-elec-watch',
    sku: 'ELC-WTC-PRO',
    name: 'ApexFit Smart Watch Series 5',
    description: 'AMOLED health & fitness tracker with GPS, heart-rate monitoring, sleep insights, and 10-day battery endurance.',
    category: 'Electronics',
    priceEtb: 11200,
    stock: 15,
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80',
    rating: 4.5,
  },
  {
    id: 'prd-elec-powerbank',
    sku: 'ELC-PWR-20K',
    name: 'VoltEdge 20,000mAh Fast Power Bank',
    description: 'USB-C PD 65W portable charger capable of powering smartphones, tablets, and compact laptops on the move.',
    category: 'Electronics',
    priceEtb: 4200,
    stock: 4,
    imageUrl: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=600&q=80',
    rating: 4.7,
  },
  {
    id: 'prd-fash-shemma',
    sku: 'FSH-SHM-101',
    name: 'Handwoven Cotton Habesha Scarf (Netela)',
    description: 'Authentic handloom cotton scarf featuring a modern geometric tibeb border woven by local Addis Ababa artisans.',
    category: 'Fashion',
    priceEtb: 2800,
    stock: 27,
    imageUrl: 'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=600&q=80',
    rating: 4.9,
  },
  {
    id: 'prd-fash-backpack',
    sku: 'FSH-BAG-TEC',
    name: 'Urban Nomad Water-Resistant Laptop Backpack',
    description: 'Sleek 24L commuter backpack with padded 16" laptop compartment, hidden passport pocket, and luggage strap.',
    category: 'Fashion',
    priceEtb: 3950,
    stock: 19,
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&q=80',
    rating: 4.6,
  },
  {
    id: 'prd-fash-sneakers',
    sku: 'FSH-SNK-42',
    name: 'Addis Stride Leather Casual Sneakers',
    description: 'Ethically crafted full-grain Ethiopian leather sneakers with cushioned EVA insole for everyday city comfort.',
    category: 'Fashion',
    priceEtb: 5400,
    stock: 14,
    imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=80',
    rating: 4.7,
  },
  {
    id: 'prd-home-jebena',
    sku: 'HOM-JEB-SET',
    name: 'Artisan Clay Jebena Coffee Ceremony Set',
    description: 'Hand-thrown black clay jebena pot with 6 porcelain cini cups and matching wooden serving tray.',
    category: 'Home & Living',
    priceEtb: 3400,
    stock: 12,
    imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?w=600&q=80',
    rating: 4.9,
  },
  {
    id: 'prd-home-lamp',
    sku: 'HOM-LMP-LED',
    name: 'Minimalist Warm LED Desk Lamp',
    description: 'Dimmable architect desk lamp with USB charging port and adjustable arm — ideal for late-night coding sessions.',
    category: 'Home & Living',
    priceEtb: 2950,
    stock: 22,
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600&q=80',
    rating: 4.5,
  },
  {
    id: 'prd-book-cbse',
    sku: 'BOK-SWE-5107',
    name: 'Component-Based Software Engineering Handbook',
    description: 'Comprehensive academic reference covering component models, interface contracts, composition patterns, and microservices.',
    category: 'Books',
    priceEtb: 1850,
    stock: 30,
    imageUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&q=80',
    rating: 4.8,
  },
  {
    id: 'prd-book-arch',
    sku: 'BOK-ARC-DEV',
    name: 'Designing Distributed Systems & APIs',
    description: 'Practical guide to OpenAPI contracts, event-driven architecture, idempotency, Docker packaging, and observability.',
    category: 'Books',
    priceEtb: 2100,
    stock: 25,
    imageUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600&q=80',
    rating: 4.9,
  },
];

export function createCatalogApp(options = {}) {
  const logger = createLogger('catalog-service');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = options.dbPath || path.join(dataDir, 'catalog.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const publishEvent = options.publishEvent || createEventPublisher('catalog-service');

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      price_etb REAL NOT NULL CHECK(price_etb >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      image_url TEXT DEFAULT '',
      rating REAL DEFAULT 4.5,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  function mapProduct(row) {
    if (!row) return null;
    return {
      id: row.id,
      sku: row.sku,
      name: row.name,
      description: row.description,
      category: row.category,
      priceEtb: Number(row.price_etb),
      stock: Number(row.stock),
      imageUrl: row.image_url,
      rating: Number(row.rating),
      active: Boolean(row.active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // Seed default catalog only when empty
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM products').get();
  if (countRow.cnt === 0) {
    const stmt = db.prepare(`
      INSERT INTO products (id, sku, name, description, category, price_etb, stock, image_url, rating, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const p of DEFAULT_PRODUCTS) {
      stmt.run(p.id, p.sku, p.name, p.description, p.category, p.priceEtb, p.stock, p.imageUrl, p.rating, now, now);
    }
  }

  const router = createRouter();

  router.get('/catalog/products', async ({ query }) => {
    const clauses = ['active = 1'];
    const params = [];

    if (query.q && String(query.q).trim()) {
      const like = `%${String(query.q).trim().toLowerCase()}%`;
      clauses.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ? OR LOWER(sku) LIKE ?)');
      params.push(like, like, like, like);
    }
    if (query.category && query.category !== 'all') {
      clauses.push('category = ?');
      params.push(query.category);
    }
    if (query.minPrice !== undefined && query.minPrice !== '') {
      clauses.push('price_etb >= ?');
      params.push(Number(query.minPrice));
    }
    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      clauses.push('price_etb <= ?');
      params.push(Number(query.maxPrice));
    }
    if (query.inStock === 'true' || query.inStock === '1') {
      clauses.push('stock > 0');
    }

    let orderBy = 'rating DESC, created_at DESC';
    switch (query.sort) {
      case 'price_asc':
        orderBy = 'price_etb ASC';
        break;
      case 'price_desc':
        orderBy = 'price_etb DESC';
        break;
      case 'rating':
        orderBy = 'rating DESC';
        break;
      case 'newest':
        orderBy = 'created_at DESC';
        break;
      case 'stock_asc':
        orderBy = 'stock ASC';
        break;
      default:
        orderBy = 'rating DESC, name ASC';
    }

    const sql = `SELECT * FROM products WHERE ${clauses.join(' AND ')} ORDER BY ${orderBy}`;
    const rows = db.prepare(sql).all(...params);
    return { body: { products: rows.map(mapProduct), total: rows.length } };
  });

  router.get('/catalog/categories', async () => {
    const rows = db.prepare(`
      SELECT category, COUNT(*) AS count, SUM(stock) AS totalStock
      FROM products WHERE active = 1
      GROUP BY category ORDER BY category ASC
    `).all();
    return { body: { categories: rows } };
  });

  router.get('/catalog/products/:id', async ({ params }) => {
    const row = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(params.id);
    if (!row) throw new HttpError(404, 'Product not found', 'NOT_FOUND');
    return { body: { product: mapProduct(row) } };
  });

  router.post('/catalog/products', async ({ body, headers }) => {
    requireRole(headers, ['admin']);
    const name = String(body.name || '').trim();
    const category = String(body.category || '').trim();
    const priceEtb = Number(body.priceEtb);
    const stock = Number(body.stock ?? 0);
    const sku = String(body.sku || `SKU-${crypto.randomUUID().slice(0, 6).toUpperCase()}`).trim();

    if (!name || !category || !Number.isFinite(priceEtb) || priceEtb < 0 || !Number.isInteger(stock) || stock < 0) {
      throw new HttpError(400, 'Valid name, category, priceEtb (>=0), and integer stock (>=0) are required', 'VALIDATION_ERROR');
    }

    const id = `prd-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO products (id, sku, name, description, category, price_etb, stock, image_url, rating, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        id,
        sku,
        name,
        String(body.description || name).trim(),
        category,
        priceEtb,
        stock,
        String(body.imageUrl || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80'),
        Number(body.rating ?? 4.5),
        now,
        now
      );
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        throw new HttpError(409, `Product SKU ${sku} already exists`, 'DUPLICATE_SKU');
      }
      throw err;
    }

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    return { status: 201, body: { product: mapProduct(created) } };
  });

  router.put('/catalog/products/:id', async ({ params, body, headers }) => {
    requireRole(headers, ['admin']);
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(params.id);
    if (!existing) throw new HttpError(404, 'Product not found', 'NOT_FOUND');

    const sku = body.sku !== undefined ? String(body.sku).trim() : existing.sku;
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const description = body.description !== undefined ? String(body.description).trim() : existing.description;
    const category = body.category !== undefined ? String(body.category).trim() : existing.category;
    const priceEtb = body.priceEtb !== undefined ? Number(body.priceEtb) : Number(existing.price_etb);
    const stock = body.stock !== undefined ? Number(body.stock) : Number(existing.stock);
    const imageUrl = body.imageUrl !== undefined ? String(body.imageUrl) : existing.image_url;
    const now = new Date().toISOString();

    if (!sku || !name || !category || !Number.isFinite(priceEtb) || priceEtb < 0 || !Number.isInteger(stock) || stock < 0) {
      throw new HttpError(400, 'Valid sku, name, category, finite priceEtb (>=0), and non-negative integer stock required', 'VALIDATION_ERROR');
    }

    try {
      db.prepare(`
        UPDATE products
        SET sku = ?, name = ?, description = ?, category = ?, price_etb = ?, stock = ?, image_url = ?, updated_at = ?
        WHERE id = ?
      `).run(sku, name, description, category, priceEtb, stock, imageUrl, now, params.id);
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        throw new HttpError(409, `Product SKU ${sku} already exists`, 'DUPLICATE_SKU');
      }
      throw err;
    }

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(params.id);
    return { body: { product: mapProduct(updated) } };
  });

  router.delete('/catalog/products/:id', async ({ params, headers }) => {
    requireRole(headers, ['admin']);
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(params.id);
    if (!existing) throw new HttpError(404, 'Product not found', 'NOT_FOUND');
    db.prepare('UPDATE products SET active = 0, updated_at = ? WHERE id = ?').run(new Date().toISOString(), params.id);
    return { body: { deleted: true, id: params.id } };
  });

  // Internal contract for cart-service checkout: atomically validate & decrement stock
  router.post('/catalog/inventory/reserve', async ({ body, headers, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) throw new HttpError(400, 'items array is required', 'VALIDATION_ERROR');

    const reserved = [];
    const lowStockAlerts = [];
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const item of items) {
        const qty = Number(item.quantity);
        if (!item.productId || !Number.isInteger(qty) || qty <= 0) {
          throw new HttpError(400, 'Invalid productId or quantity', 'VALIDATION_ERROR');
        }
        const product = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(item.productId);
        if (!product) {
          throw new HttpError(404, `Product ${item.productId} not found`, 'PRODUCT_NOT_FOUND');
        }
        if (product.stock < qty) {
          throw new HttpError(409, `Insufficient stock for ${product.name} (available: ${product.stock})`, 'INSUFFICIENT_STOCK');
        }
        const newStock = product.stock - qty;
        db.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?').run(newStock, now, product.id);
        reserved.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          category: product.category,
          unitPriceEtb: Number(product.price_etb),
          quantity: qty,
          lineTotalEtb: Number(product.price_etb) * qty,
          imageUrl: product.image_url,
          remainingStock: newStock,
        });
        if (newStock <= 5) {
          lowStockAlerts.push({ productId: product.id, sku: product.sku, name: product.name, remainingStock: newStock });
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    for (const alert of lowStockAlerts) {
      await publishEvent('stock.low', alert, correlationId);
    }

    return { body: { reserved } };
  });

  // Compensating transaction: release stock when payment fails or order cancelled
  router.post('/catalog/inventory/release', async ({ body, headers }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const items = Array.isArray(body.items) ? body.items : [];
    const now = new Date().toISOString();
    const stmt = db.prepare('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?');
    for (const item of items) {
      const qty = Number(item.quantity);
      if (item.productId && Number.isInteger(qty) && qty > 0) {
        stmt.run(qty, now, item.productId);
      }
    }
    return { body: { released: true, count: items.length } };
  });

  const server = createServiceServer({
    name: 'catalog-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Product Catalogue, Search, Filtering & Inventory Control',
      providedInterfaces: [
        'IProductCatalog (GET /catalog/products, /catalog/products/:id, /catalog/categories)',
        'IProductAdmin (POST/PUT/DELETE /catalog/products)',
        'IInventoryReserve (POST /catalog/inventory/reserve & /release)',
      ],
      requiredInterfaces: ['IEventPublish (stock.low -> event-bus)'],
      contract: 'contracts/openapi.yaml#/paths/~1api~1catalog',
      database: 'SQLite (catalog.db)',
    },
  });

  return { server, db, close: () => db.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.CATALOG_PORT || process.env.PORT || 3002);
  const { server } = createCatalogApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[catalog-service] listening on http://localhost:${port}`);
  });
}
