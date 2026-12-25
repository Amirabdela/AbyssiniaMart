/**
 * AbyssiniaMart SPA Frontend — Zero-dependency modern client application.
 * Communicates strictly through the API Gateway (/api/*).
 */

const state = {
  view: 'shop',
  token: localStorage.getItem('abm_token') || null,
  user: JSON.parse(localStorage.getItem('abm_user') || 'null'),
  products: [],
  categories: [],
  cart: { items: [], itemCount: 0, subtotalEtb: 0, shippingEtb: 0, taxEtb: 0, totalEtb: 0 },
  providers: [],
  filters: { q: '', category: 'all', sort: 'featured', inStock: false, maxPrice: '' },
  adminTab: 'overview',
  reportFilters: { from: '', to: '', status: 'all', category: 'all' },
  notifChannel: 'in_app',
  unreadCount: 0,
};

const ORDER_STEPS = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
const ALLOWED_NEXT = {
  PENDING: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

// ---------------- Utility Helpers ----------------
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtEtb(num) {
  return `ETB ${Number(num || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtDate(iso) {
  if (!iso) return '-';
  return String(iso).replace('T', ' ').slice(0, 16);
}

// Generates a crisp offline SVG fallback data URI if external Unsplash image fails (zero broken images!)
function fallbackImage(category, name) {
  const palette = {
    'Coffee & Spices': ['#451a03', '#b45309', '☕'],
    Electronics: ['#0f172a', '#2563eb', '💻'],
    Fashion: ['#4c1d95', '#db2777', '🧵'],
    'Home & Living': ['#134e4a', '#0d9488', '🏠'],
    Books: ['#1e3a8a', '#3b82f6', '📘'],
  };
  const [c1, c2, icon] = palette[category] || ['#1e293b', '#0f766e', '🛍'];
  const label = esc((name || category || 'Product').slice(0, 26));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
    <rect width="400" height="260" fill="url(#g)"/>
    <text x="200" y="128" font-size="68" text-anchor="middle">${icon}</text>
    <text x="200" y="198" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#ffffff" fill-opacity="0.92" text-anchor="middle">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function toast(message, isError = false) {
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (options.body && typeof options.body !== 'string') {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) {
    if (res.status === 401 && state.token && !path.includes('/auth/login')) {
      logout(false);
    }
    throw new Error(json?.error?.message || `Request failed (HTTP ${res.status})`);
  }
  return json;
}

// Authenticated binary file download helper (PDF / Excel / CSV)
async function downloadReport(format) {
  try {
    const q = new URLSearchParams();
    Object.entries(state.reportFilters).forEach(([k, v]) => {
      if (v && v !== 'all') q.set(k, v);
    });
    const res = await fetch(`/api/reports/export/${format}?${q.toString()}`, {
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `Export failed (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const ext = format === 'excel' ? 'xlsx' : format;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `abyssiniamart-sales-report-${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Downloaded ${ext.toUpperCase()} report successfully!`);
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- Auth Management ----------------
function saveAuth(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem('abm_user', JSON.stringify(user));
  localStorage.setItem('abm_token', token);
  renderHeader();
}

function logout(showToast = true) {
  state.user = null;
  state.token = null;
  state.cart = { items: [], itemCount: 0, subtotalEtb: 0, shippingEtb: 0, taxEtb: 0, totalEtb: 0 };
  state.unreadCount = 0;
  localStorage.removeItem('abm_user');
  localStorage.removeItem('abm_token');
  renderHeader();
  if (showToast) toast('Signed out safely.');
  navigate('shop');
}

function renderHeader() {
  const isLogged = Boolean(state.user);
  const isAdmin = state.user?.role === 'admin';

  document.getElementById('navOrders').classList.toggle('hidden', !isLogged);
  document.getElementById('navAdmin').classList.toggle('hidden', !isAdmin);
  document.getElementById('notifBtn').classList.toggle('hidden', !isLogged);

  document.getElementById('cartBadge').textContent = String(state.cart.itemCount || 0);
  const nBadge = document.getElementById('notifBadge');
  nBadge.textContent = String(state.unreadCount || 0);
  nBadge.classList.toggle('hidden', !isLogged || state.unreadCount === 0);

  const authBox = document.getElementById('authControls');
  if (isLogged) {
    authBox.innerHTML = `
      <div class="user-chip">
        <span>${esc(state.user.fullName.split(' ')[0])}</span>
        <span class="role-pill ${isAdmin ? 'admin' : ''}">${esc(state.user.role)}</span>
        <button class="btn btn-secondary btn-sm" style="padding:3px 9px" onclick="logout()">Exit</button>
      </div>
    `;
  } else {
    authBox.innerHTML = `<button class="btn btn-primary btn-sm" onclick="openAuthModal('login')">Sign In</button>`;
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });
}

// ---------------- Modals & Drawers ----------------
function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
  document.getElementById('modalBox').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
  document.getElementById('modalBox').classList.add('hidden');
}

function openAuthModal(mode = 'login') {
  const isLogin = mode === 'login';
  openModal(
    isLogin ? 'Sign In to AbyssiniaMart' : 'Create Customer Account',
    `
      <div style="display:flex;gap:8px;margin-bottom:14px">
        <button class="btn btn-sm ${isLogin ? 'btn-primary' : 'btn-secondary'}" onclick="openAuthModal('login')">Sign In</button>
        <button class="btn btn-sm ${!isLogin ? 'btn-primary' : 'btn-secondary'}" onclick="openAuthModal('register')">Register</button>
      </div>
      <form onsubmit="submitAuth(event, '${mode}')">
        ${!isLogin ? `
          <label class="field"><span>Full Name</span><input name="fullName" required placeholder="e.g. Abebe Kebede" /></label>
          <label class="field"><span>Phone (optional, synthetic)</span><input name="phone" placeholder="+251911000202" /></label>
        ` : ''}
        <label class="field"><span>Email Address</span><input name="email" type="email" required id="authEmail" placeholder="name@abyssiniamart.et" /></label>
        <label class="field"><span>Password</span><input name="password" type="password" required id="authPass" minlength="6" placeholder="••••••••" /></label>
        <button type="submit" class="btn btn-primary btn-block">${isLogin ? 'Sign In' : 'Create Account'}</button>
      </form>
      ${isLogin ? `
        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);font-size:0.82rem;color:var(--muted)">
          <strong>Quick Demo Accounts (synthetic):</strong>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary btn-sm" onclick="fillDemo('customer@abyssiniamart.et','Customer@123')">Fill Customer</button>
            <button type="button" class="btn btn-accent btn-sm" onclick="fillDemo('admin@abyssiniamart.et','Admin@123')">Fill Admin</button>
          </div>
        </div>
      ` : ''}
    `
  );
}

function fillDemo(email, pass) {
  document.getElementById('authEmail').value = email;
  document.getElementById('authPass').value = pass;
}

async function submitAuth(e, mode) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = Object.fromEntries(fd.entries());
  try {
    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const res = await api(endpoint, { method: 'POST', body: payload });
    saveAuth(res.user, res.token);
    closeModal();
    toast(`Welcome, ${res.user.fullName}! (${res.user.role})`);
    await Promise.all([refreshCart(), refreshUnreadCount()]);
    renderHeader();
    if (res.user.role === 'admin' && mode === 'login') {
      navigate('admin');
    } else {
      navigate(state.view);
    }
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- Data Loaders ----------------
async function refreshCart() {
  if (!state.token) {
    state.cart = { items: [], itemCount: 0, subtotalEtb: 0, shippingEtb: 0, taxEtb: 0, totalEtb: 0 };
    renderHeader();
    return;
  }
  try {
    const res = await api('/api/cart');
    state.cart = res.cart;
    renderHeader();
  } catch {
    // ignore silently
  }
}

async function refreshUnreadCount() {
  if (!state.token) return;
  try {
    const res = await api('/api/notifications');
    state.unreadCount = res.unreadCount || 0;
    renderHeader();
  } catch {
    // ignore
  }
}

async function loadProviders() {
  if (state.providers.length > 0) return;
  try {
    const res = await api('/api/payments/providers');
    state.providers = res.providers || [];
  } catch {
    state.providers = [];
  }
}

// ---------------- Navigation ----------------
function navigate(view) {
  if ((view === 'orders' || view === 'notifications') && !state.user) {
    openAuthModal('login');
    return;
  }
  if (view === 'admin' && state.user?.role !== 'admin') {
    toast('Admin role required to access this dashboard.', true);
    return;
  }
  state.view = view;
  renderHeader();
  if (view === 'shop') renderShopView();
  else if (view === 'track') renderTrackView();
  else if (view === 'orders') renderOrdersView();
  else if (view === 'notifications') renderNotificationsView();
  else if (view === 'admin') renderAdminView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------------- VIEW 1: SHOP STOREFRONT ----------------
async function renderShopView() {
  const app = document.getElementById('app');
  try {
    const [catRes, prodRes] = await Promise.all([
      api('/api/catalog/categories'),
      fetchFilteredProducts(),
    ]);
    state.categories = catRes.categories || [];
    state.products = prodRes.products || [];
  } catch (err) {
    app.innerHTML = `<div class="card"><h3>Catalog Unavailable</h3><p>${esc(err.message)}</p></div>`;
    return;
  }

  app.innerHTML = `
    <section class="hero">
      <div>
        <h1>Component-Based Ethiopian E-Commerce</h1>
        <p>Browse specialty Ethiopian coffee, electronics, fashion, books, and home goods. Built on 9 loosely coupled microservices with OpenAPI 3.1, AsyncAPI 3.0, sandbox payments, and PDF/Excel analytics.</p>
        <div class="hero-badges">
          <span class="hero-chip">9 Independent Components</span>
          <span class="hero-chip">Chapa &amp; telebirr Sandbox</span>
          <span class="hero-chip">Event-Driven Notifications</span>
          <span class="hero-chip">PDF &amp; Excel Reports</span>
        </div>
      </div>
      <div class="hero-panel">
        <h4>Instant Demo Credentials</h4>
        <div class="demo-cred">
          <div><div>Customer</div><code>customer@abyssiniamart.et</code></div>
          <button class="btn btn-secondary btn-sm" onclick="quickLogin('customer@abyssiniamart.et','Customer@123')">Demo</button>
        </div>
        <div class="demo-cred">
          <div><div>Admin Dashboard</div><code>admin@abyssiniamart.et</code></div>
          <button class="btn btn-accent btn-sm" onclick="quickLogin('admin@abyssiniamart.et','Admin@123')">Admin</button>
        </div>
        <div style="font-size:0.75rem;color:#cbd5e1;margin-top:6px">Password shown in sign-in modal · Synthetic data only.</div>
      </div>
    </section>

    <div class="filter-bar">
      <input class="search-input" id="searchInput" type="search" placeholder="Search products, SKU, or category (e.g. Coffee, Laptop, Jebena)..." value="${esc(state.filters.q)}" oninput="debouncedSearch(this.value)" />
      <select style="width:auto;min-width:165px" onchange="state.filters.sort=this.value; reloadProductsGrid()">
        <option value="featured" ${state.filters.sort === 'featured' ? 'selected' : ''}>Sort: Featured</option>
        <option value="price_asc" ${state.filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
        <option value="price_desc" ${state.filters.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
        <option value="rating" ${state.filters.sort === 'rating' ? 'selected' : ''}>Top Rated</option>
      </select>
      <input style="width:130px" type="number" min="0" placeholder="Max ETB" value="${esc(state.filters.maxPrice)}" onchange="state.filters.maxPrice=this.value; reloadProductsGrid()" />
      <label style="display:flex;align-items:center;gap:6px;font-size:0.84rem;white-space:nowrap;cursor:pointer">
        <input type="checkbox" style="width:auto" ${state.filters.inStock ? 'checked' : ''} onchange="state.filters.inStock=this.checked; reloadProductsGrid()" />
        In Stock Only
      </label>
    </div>

    <div class="cat-pills">
      <button class="cat-pill ${state.filters.category === 'all' ? 'active' : ''}" onclick="setCategory('all')">All Categories</button>
      ${state.categories
        .map(
          (c) => `<button class="cat-pill ${state.filters.category === c.category ? 'active' : ''}" onclick="setCategory('${esc(c.category)}')">${esc(c.category)} (${c.count})</button>`
        )
        .join('')}
    </div>

    <div id="productGridWrap">${renderProductGridHtml(state.products)}</div>
  `;
}

async function fetchFilteredProducts() {
  const q = new URLSearchParams();
  if (state.filters.q) q.set('q', state.filters.q);
  if (state.filters.category && state.filters.category !== 'all') q.set('category', state.filters.category);
  if (state.filters.sort) q.set('sort', state.filters.sort);
  if (state.filters.inStock) q.set('inStock', 'true');
  if (state.filters.maxPrice) q.set('maxPrice', state.filters.maxPrice);
  return api(`/api/catalog/products?${q.toString()}`);
}

let searchTimer;
function debouncedSearch(val) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.filters.q = val;
    reloadProductsGrid();
  }, 220);
}

function setCategory(cat) {
  state.filters.category = cat;
  renderShopView();
}

async function reloadProductsGrid() {
  const res = await fetchFilteredProducts();
  state.products = res.products || [];
  const wrap = document.getElementById('productGridWrap');
  if (wrap) wrap.innerHTML = renderProductGridHtml(state.products);
}

function renderProductGridHtml(products) {
  if (!products.length) {
    return `<div class="card empty-state"><h3>No matching products</h3><p>Try clearing your search or price filter.</p></div>`;
  }
  return `
    <div class="product-grid">
      ${products
        .map((p) => {
          const fb = fallbackImage(p.category, p.name);
          const lowStock = p.stock > 0 && p.stock <= 5;
          return `
            <article class="product-card">
              <div class="product-media" onclick="openProductModal('${esc(p.id)}')">
                <img src="${esc(p.imageUrl || fb)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${fb}'" />
                <span class="stock-tag ${lowStock ? 'low' : ''}">${p.stock === 0 ? 'Out of stock' : lowStock ? `Only ${p.stock} left!` : `${p.stock} in stock`}</span>
              </div>
              <div class="product-body">
                <div class="product-cat">${esc(p.category)}</div>
                <h3 class="product-title" onclick="openProductModal('${esc(p.id)}')">${esc(p.name)}</h3>
                <p class="product-desc">${esc(p.description)}</p>
                <div class="product-foot">
                  <div>
                    <div class="price">${fmtEtb(p.priceEtb)}</div>
                    <div class="rating">★ ${Number(p.rating).toFixed(1)} · ${esc(p.sku)}</div>
                  </div>
                  <button class="btn btn-primary btn-sm" ${p.stock === 0 ? 'disabled' : ''} onclick="addToCart('${esc(p.id)}')">+ Cart</button>
                </div>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

async function quickLogin(email, password) {
  try {
    const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    saveAuth(res.user, res.token);
    await Promise.all([refreshCart(), refreshUnreadCount()]);
    toast(`Signed in as ${res.user.fullName} (${res.user.role})`);
    navigate(res.user.role === 'admin' ? 'admin' : 'shop');
  } catch (err) {
    toast(err.message, true);
  }
}

function openProductModal(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  const fb = fallbackImage(p.category, p.name);
  openModal(
    p.name,
    `
      <img src="${esc(p.imageUrl || fb)}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='${fb}'" style="width:100%;height:220px;object-fit:cover;border-radius:12px;margin-bottom:14px" />
      <div class="product-cat">${esc(p.category)} · SKU ${esc(p.sku)}</div>
      <p style="color:#334155">${esc(p.description)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0">
        <div>
          <div style="font-size:1.4rem;font-weight:800">${fmtEtb(p.priceEtb)}</div>
          <div class="rating">★ ${Number(p.rating).toFixed(1)} · ${p.stock} available in inventory</div>
        </div>
        <button class="btn btn-primary" ${p.stock === 0 ? 'disabled' : ''} onclick="addToCart('${esc(p.id)}');closeModal()">Add to Cart</button>
      </div>
    `
  );
}

// ---------------- CART & CHECKOUT ----------------
async function addToCart(productId, qty = 1) {
  if (!state.user) {
    toast('Please sign in first to add items to your cart.');
    openAuthModal('login');
    return;
  }
  try {
    const res = await api('/api/cart/items', { method: 'POST', body: { productId, quantity: qty } });
    state.cart = res.cart;
    renderHeader();
    toast('Added to cart!');
  } catch (err) {
    toast(err.message, true);
  }
}

async function openCart() {
  if (!state.user) {
    openAuthModal('login');
    return;
  }
  await Promise.all([refreshCart(), loadProviders()]);
  renderCartDrawer();
  document.getElementById('cartBackdrop').classList.remove('hidden');
  document.getElementById('cartDrawer').classList.remove('hidden');
}

function closeCart() {
  document.getElementById('cartBackdrop').classList.add('hidden');
  document.getElementById('cartDrawer').classList.add('hidden');
}

function renderCartDrawer() {
  const body = document.getElementById('cartDrawerBody');
  const c = state.cart;
  if (!c.items.length) {
    body.innerHTML = `<div class="empty-state"><h3>Your cart is empty</h3><p>Add Ethiopian coffee, electronics, or books to test checkout.</p><button class="btn btn-primary" onclick="closeCart()">Browse Shop</button></div>`;
    return;
  }
  const threshold = c.freeShippingThresholdEtb || 5000;
  const pct = Math.min(100, Math.round((c.subtotalEtb / threshold) * 100));
  const remaining = Math.max(0, threshold - c.subtotalEtb);

  body.innerHTML = `
    <div style="font-size:0.82rem;color:var(--muted)">
      ${remaining === 0 ? '🎉 You unlocked <strong>FREE delivery</strong>!' : `Add <strong>${fmtEtb(remaining)}</strong> more for free delivery`}
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div>

    ${c.items
      .map((item) => {
        const fb = fallbackImage(item.category, item.name);
        return `
          <div class="cart-item">
            <img src="${esc(item.imageUrl || fb)}" alt="${esc(item.name)}" onerror="this.onerror=null;this.src='${fb}'" />
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:0.88rem">${esc(item.name)}</div>
              <div style="color:var(--muted);font-size:0.8rem">${fmtEtb(item.priceEtb)} each</div>
              <div class="qty-row">
                <button class="qty-btn" onclick="updateCartQty('${esc(item.productId)}', ${item.quantity - 1})">−</button>
                <strong>${item.quantity}</strong>
                <button class="qty-btn" onclick="updateCartQty('${esc(item.productId)}', ${item.quantity + 1})">+</button>
                <button class="btn btn-secondary btn-sm" style="padding:2px 8px;margin-left:auto" onclick="updateCartQty('${esc(item.productId)}', 0)">Remove</button>
              </div>
            </div>
            <div style="font-weight:700;font-size:0.88rem;white-space:nowrap">${fmtEtb(item.lineTotalEtb)}</div>
          </div>
        `;
      })
      .join('')}

    <div style="margin:14px 0">
      <div class="summary-row"><span>Subtotal</span><span>${fmtEtb(c.subtotalEtb)}</span></div>
      <div class="summary-row"><span>Delivery</span><span>${c.shippingEtb === 0 ? 'FREE' : fmtEtb(c.shippingEtb)}</span></div>
      <div class="summary-row"><span>VAT (15% demo)</span><span>${fmtEtb(c.taxEtb)}</span></div>
      <div class="summary-row total"><span>Total</span><span>${fmtEtb(c.totalEtb)}</span></div>
    </div>

    <form onsubmit="submitCheckout(event)" style="border-top:1px solid var(--border);padding-top:14px">
      <h4 style="margin:0 0 10px">Checkout · Sandbox Payment</h4>
      <label class="field"><span>Shipping Address</span><input name="shippingAddress" required value="Bole Road, Near Edna Mall" /></label>
      <label class="field">
        <span>City</span>
        <select name="shippingCity">
          <option>Addis Ababa</option><option>Adama</option><option>Bahir Dar</option><option>Hawassa</option><option>Mekelle</option><option>Dire Dawa</option>
        </select>
      </label>
      <label class="field">
        <span>Payment Gateway Adapter (Sandbox Only)</span>
        <select name="provider">
          ${(state.providers.length ? state.providers : [
            { id: 'chapa-sandbox', name: 'Chapa Test Mode (Sandbox)' },
            { id: 'telebirr-sandbox', name: 'telebirr Sandbox Wallet' },
            { id: 'card-sandbox', name: 'Test Card Gateway (Sandbox)' },
          ]).map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Test Phone / Card Last 4 (Optional)</span><input name="detail" placeholder="0911000101 or 4242" /></label>
      <label class="field">
        <span>Simulate Gateway Outcome</span>
        <select name="simulateOutcome">
          <option value="success">✓ Succeed (Confirm Order &amp; Emit Events)</option>
          <option value="decline">✗ Decline (Test Saga Stock Rollback!)</option>
        </select>
      </label>
      <button type="submit" class="btn btn-primary btn-block" id="checkoutBtn">Pay ${fmtEtb(c.totalEtb)} (Sandbox)</button>
    </form>
  `;
}

async function updateCartQty(productId, quantity) {
  try {
    const res = await api(`/api/cart/items/${productId}`, { method: 'PATCH', body: { quantity } });
    state.cart = res.cart;
    renderHeader();
    renderCartDrawer();
  } catch (err) {
    toast(err.message, true);
  }
}

async function submitCheckout(e) {
  e.preventDefault();
  const btn = document.getElementById('checkoutBtn');
  btn.disabled = true;
  btn.textContent = 'Processing sandbox payment...';
  const fd = new FormData(e.target);
  const detail = String(fd.get('detail') || '').trim();
  const provider = String(fd.get('provider'));

  try {
    const res = await api('/api/cart/checkout', {
      method: 'POST',
      body: {
        shippingAddress: fd.get('shippingAddress'),
        shippingCity: fd.get('shippingCity'),
        provider,
        simulateOutcome: fd.get('simulateOutcome'),
        paymentDetails: provider === 'card-sandbox' ? { cardLast4: detail || '4242' } : { phone: detail || '0911000101' },
      },
    });
    closeCart();
    await Promise.all([refreshCart(), refreshUnreadCount()]);
    toast(res.message);
    openModal(
      'Order Confirmed! 🎉',
      `
        <p>Your sandbox order has been persisted and domain events were published to <strong>event-bus → notification-service</strong>.</p>
        <div class="card" style="background:var(--surface-alt);margin:12px 0">
          <div class="summary-row"><span>Order Number</span><strong>${esc(res.order.orderNumber)}</strong></div>
          <div class="summary-row"><span>Tracking Code</span><strong>${esc(res.order.trackingCode)}</strong></div>
          <div class="summary-row"><span>Payment Ref</span><code>${esc(res.payment.reference)}</code></div>
          <div class="summary-row"><span>Total Paid (Sandbox)</span><strong>${fmtEtb(res.order.totalEtb)}</strong></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button class="btn btn-secondary" onclick="closeModal();navigate('orders')">View My Orders</button>
          <button class="btn btn-primary" onclick="closeModal();navigate('track');setTimeout(()=>trackLookup('${esc(res.order.trackingCode)}'),120)">Track Order</button>
        </div>
      `
    );
  } catch (err) {
    toast(err.message, true);
    btn.disabled = false;
    btn.textContent = `Pay ${fmtEtb(state.cart.totalEtb)} (Sandbox)`;
    await refreshUnreadCount();
  }
}

// ---------------- VIEW 2: PUBLIC ORDER TRACKING ----------------
function renderTrackView() {
  document.getElementById('app').innerHTML = `
    <div class="card" style="max-width:760px;margin:0 auto">
      <h2 style="margin-top:0">Track Your Order</h2>
      <p style="color:var(--muted);margin-top:-6px">Enter an order number (e.g. <code>ABM-2026-10001</code>) or tracking code (<code>TRK-...</code>). Public read interface — no login required.</p>
      <form onsubmit="event.preventDefault(); trackLookup(document.getElementById('trackInput').value)" style="display:flex;gap:10px;flex-wrap:wrap">
        <input id="trackInput" style="flex:1;min-width:220px" placeholder="ABM-2026-10001 or TRK-..." value="ABM-2026-10001" required />
        <button class="btn btn-primary" type="submit">Track Shipment</button>
      </form>
      <div id="trackResult" style="margin-top:20px"></div>
    </div>
  `;
}

async function trackLookup(code) {
  const input = document.getElementById('trackInput');
  if (input) input.value = code;
  const out = document.getElementById('trackResult');
  out.innerHTML = '<p style="color:var(--muted)">Looking up shipment...</p>';
  try {
    const res = await api(`/api/orders/track/${encodeURIComponent(code.trim())}`);
    const t = res.tracking;
    const activeIdx = ORDER_STEPS.indexOf(t.status);
    out.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding-bottom:12px;border-bottom:1px solid var(--border)">
        <div>
          <strong style="font-size:1.1rem">${esc(t.orderNumber)}</strong>
          <div style="font-size:0.84rem;color:var(--muted)">Tracking: <code>${esc(t.trackingCode)}</code> · Destination: ${esc(t.shippingCity)}</div>
        </div>
        <span class="status-pill status-${esc(t.status)}">${esc(t.status)}</span>
      </div>

      ${t.status !== 'CANCELLED' ? `
        <div class="timeline">
          ${ORDER_STEPS.map((step, i) => `
            <div class="tl-step ${i <= activeIdx ? 'done' : ''}">
              <div class="tl-dot">${i <= activeIdx ? '✓' : i + 1}</div>
              <div>${step}</div>
            </div>
          `).join('')}
        </div>
      ` : '<p style="color:var(--danger);font-weight:700">This order was cancelled.</p>'}

      <h4>Status History</h4>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Status</th><th>Note</th><th>Timestamp</th></tr></thead>
          <tbody>
            ${t.history.slice().reverse().map((h) => `
              <tr>
                <td><span class="status-pill status-${esc(h.status)}">${esc(h.status)}</span></td>
                <td>${esc(h.note)}</td>
                <td>${fmtDate(h.timestamp)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<div style="color:var(--danger);font-weight:600">${esc(err.message)}</div>`;
  }
}

// ---------------- VIEW 3: MY ORDERS ----------------
async function renderOrdersView() {
  const app = document.getElementById('app');
  try {
    const res = await api('/api/orders');
    const orders = res.orders || [];
    app.innerHTML = `
      <h2>My Orders (${orders.length})</h2>
      ${orders.length === 0 ? `<div class="card empty-state"><h3>No orders yet</h3><p>Place your first sandbox order from the storefront.</p><button class="btn btn-primary" onclick="navigate('shop')">Go Shopping</button></div>` : `
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Order #</th><th>Tracking</th><th>Date</th><th>Items</th><th>Payment</th><th>Total</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${orders.map((o) => `
                <tr>
                  <td><strong>${esc(o.orderNumber)}</strong></td>
                  <td><code>${esc(o.trackingCode)}</code></td>
                  <td>${fmtDate(o.createdAt)}</td>
                  <td>${o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                  <td>${esc(o.paymentProvider || '-')}</td>
                  <td><strong>${fmtEtb(o.totalEtb)}</strong></td>
                  <td><span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span></td>
                  <td><button class="btn btn-secondary btn-sm" onclick="navigate('track');setTimeout(()=>trackLookup('${esc(o.trackingCode)}'),120)">Track</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    `;
  } catch (err) {
    app.innerHTML = `<div class="card">${esc(err.message)}</div>`;
  }
}

// ---------------- VIEW 4: NOTIFICATIONS CENTER ----------------
async function renderNotificationsView() {
  const app = document.getElementById('app');
  const isAdmin = state.user?.role === 'admin';
  const query = isAdmin && state.notifChannel !== 'in_app'
    ? `?scope=all&channel=${state.notifChannel}`
    : isAdmin ? '?scope=all&channel=in_app' : '';
  try {
    const res = await api(`/api/notifications${query}`);
    state.unreadCount = res.unreadCount || 0;
    renderHeader();
    const list = res.notifications || [];
    app.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <h2 style="margin:0">Notifications Center</h2>
        <button class="btn btn-secondary btn-sm" onclick="markAllRead()">Mark All Read</button>
      </div>
      ${isAdmin ? `
        <div class="tabs">
          <button class="tab-btn ${state.notifChannel === 'in_app' ? 'active' : ''}" onclick="state.notifChannel='in_app';renderNotificationsView()">In-App Feed</button>
          <button class="tab-btn ${state.notifChannel === 'email' ? 'active' : ''}" onclick="state.notifChannel='email';renderNotificationsView()">Simulated Email Outbox</button>
          <button class="tab-btn ${state.notifChannel === 'sms' ? 'active' : ''}" onclick="state.notifChannel='sms';renderNotificationsView()">Simulated SMS Outbox</button>
        </div>
      ` : ''}
      ${list.length === 0 ? `<div class="card empty-state"><p>No notifications in this channel yet.</p></div>` : list.map((n) => `
        <div class="notif-item ${!n.isRead && n.channel === 'in_app' ? 'unread' : ''}">
          <div>
            <div style="font-size:0.74rem;font-weight:700;color:var(--primary);text-transform:uppercase">${esc(n.channel)} · ${esc(n.eventType)} · ${fmtDate(n.createdAt)}</div>
            <div style="font-weight:700;margin:2px 0">${esc(n.title)}</div>
            <div style="color:#334155;font-size:0.87rem">${esc(n.message)}</div>
            <div style="font-size:0.75rem;color:var(--muted);margin-top:4px">To: ${esc(n.recipient)}</div>
          </div>
          ${!n.isRead && n.channel === 'in_app' ? `<button class="btn btn-secondary btn-sm" onclick="markRead('${esc(n.id)}')">Mark read</button>` : ''}
        </div>
      `).join('')}
    `;
  } catch (err) {
    app.innerHTML = `<div class="card">${esc(err.message)}</div>`;
  }
}

async function markRead(id) {
  await api(`/api/notifications/${id}/read`, { method: 'PATCH' });
  renderNotificationsView();
}

async function markAllRead() {
  await api('/api/notifications/read-all', { method: 'POST' });
  toast('All notifications marked as read.');
  renderNotificationsView();
}

// ---------------- VIEW 5: ADMIN DASHBOARD ----------------
async function renderAdminView() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
      <div>
        <h2 style="margin:0">Admin Control Center</h2>
        <p style="margin:2px 0 0;color:var(--muted);font-size:0.86rem">Sales analytics, PDF/Excel reports, order workflow, inventory CRUD, and live component monitor.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" onclick="downloadReport('pdf')">⬇ Export PDF</button>
        <button class="btn btn-secondary btn-sm" onclick="downloadReport('excel')">⬇ Export Excel (.xlsx)</button>
        <button class="btn btn-secondary btn-sm" onclick="downloadReport('csv')">⬇ Export CSV</button>
      </div>
    </div>

    <div class="tabs">
      <button class="tab-btn ${state.adminTab === 'overview' ? 'active' : ''}" onclick="state.adminTab='overview';renderAdminTab()">Sales Reports &amp; Charts</button>
      <button class="tab-btn ${state.adminTab === 'orders' ? 'active' : ''}" onclick="state.adminTab='orders';renderAdminTab()">Orders Management</button>
      <button class="tab-btn ${state.adminTab === 'catalog' ? 'active' : ''}" onclick="state.adminTab='catalog';renderAdminTab()">Product Catalog CRUD</button>
      <button class="tab-btn ${state.adminTab === 'architecture' ? 'active' : ''}" onclick="state.adminTab='architecture';renderAdminTab()">Components &amp; Event Bus</button>
    </div>

    <div id="adminTabContent"><div class="loading-state">Loading admin data...</div></div>
  `;
  renderAdminTab();
}

async function renderAdminTab() {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const map = { overview: 'Sales', orders: 'Orders', catalog: 'Product', architecture: 'Components' };
    b.classList.toggle('active', b.textContent.includes(map[state.adminTab]));
  });
  const container = document.getElementById('adminTabContent');
  if (!container) return;

  if (state.adminTab === 'overview') await renderAdminOverview(container);
  else if (state.adminTab === 'orders') await renderAdminOrders(container);
  else if (state.adminTab === 'catalog') await renderAdminCatalog(container);
  else if (state.adminTab === 'architecture') await renderAdminArchitecture(container);
}

// Crisp offline inline SVG charts
function svgBarChart(data, labelKey, valueKey, color = '#0f766e', valueFmt = (v) => v) {
  if (!data.length) return '<p style="color:var(--muted)">No data for selected filters.</p>';
  const max = Math.max(...data.map((d) => Number(d[valueKey]) || 0), 1);
  const w = 480;
  const rowH = 30;
  const h = data.length * rowH + 14;
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto">
    ${data.map((d, i) => {
      const val = Number(d[valueKey]) || 0;
      const barW = Math.max(4, (val / max) * 235);
      const y = i * rowH + 8;
      return `
        <text x="0" y="${y + 15}" font-size="11" fill="#334155" font-weight="600">${esc(String(d[labelKey]).slice(0, 22))}</text>
        <rect x="148" y="${y + 3}" width="235" height="16" rx="4" fill="#f1f5f9"/>
        <rect x="148" y="${y + 3}" width="${barW.toFixed(1)}" height="16" rx="4" fill="${color}"/>
        <text x="392" y="${y + 15}" font-size="11" fill="#0f172a" font-weight="700">${esc(valueFmt(val))}</text>
      `;
    }).join('')}
  </svg>`;
}

function svgLineChart(days) {
  if (days.length < 2) return '<p style="color:var(--muted)">Need at least 2 days of orders to draw trend.</p>';
  const w = 500, h = 175, padL = 52, padR = 16, padT = 16, padB = 28;
  const max = Math.max(...days.map((d) => d.revenueEtb), 1);
  const pts = days.map((d, i) => {
    const x = padL + (i / (days.length - 1)) * (w - padL - padR);
    const y = h - padB - (d.revenueEtb / max) * (h - padT - padB);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto">
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#cbd5e1"/>
    <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#cbd5e1"/>
    <polyline fill="none" stroke="#0f766e" stroke-width="2.5" points="${pts}"/>
    ${days.map((d, i) => {
      const x = padL + (i / (days.length - 1)) * (w - padL - padR);
      const y = h - padB - (d.revenueEtb / max) * (h - padT - padB);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#0f766e"><title>${d.date}: ${fmtEtb(d.revenueEtb)}</title></circle>`;
    }).join('')}
    <text x="${padL - 6}" y="${padT + 8}" font-size="10" fill="#64748b" text-anchor="end">${Math.round(max).toLocaleString()}</text>
    <text x="${padL - 6}" y="${h - padB}" font-size="10" fill="#64748b" text-anchor="end">0</text>
    <text x="${padL}" y="${h - 8}" font-size="10" fill="#64748b">${esc(days[0].date)}</text>
    <text x="${w - padR}" y="${h - 8}" font-size="10" fill="#64748b" text-anchor="end">${esc(days[days.length - 1].date)}</text>
  </svg>`;
}

async function renderAdminOverview(container) {
  const q = new URLSearchParams();
  Object.entries(state.reportFilters).forEach(([k, v]) => {
    if (v && v !== 'all') q.set(k, v);
  });
  const [res, catRes] = await Promise.all([
    api(`/api/reports/sales?${q.toString()}`),
    api('/api/catalog/categories').catch(() => ({ categories: [] })),
  ]);
  const r = res.report;
  const categoryNames = (catRes.categories || []).map((c) => c.category);
  const categoriesList = categoryNames.length ? categoryNames : ['Coffee & Spices', 'Electronics', 'Fashion', 'Home & Living', 'Books'];
  state.categories = catRes.categories || state.categories;

  container.innerHTML = `
    <div class="filter-bar">
      <div style="min-width:140px"><small style="color:var(--muted)">From Date</small><input type="date" value="${esc(state.reportFilters.from)}" onchange="state.reportFilters.from=this.value;renderAdminTab()" /></div>
      <div style="min-width:140px"><small style="color:var(--muted)">To Date</small><input type="date" value="${esc(state.reportFilters.to)}" onchange="state.reportFilters.to=this.value;renderAdminTab()" /></div>
      <div style="min-width:140px"><small style="color:var(--muted)">Status</small>
        <select onchange="state.reportFilters.status=this.value;renderAdminTab()">
          <option value="all">All Statuses</option>
          ${['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((s) => `<option value="${s}" ${state.reportFilters.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <div style="min-width:155px"><small style="color:var(--muted)">Category</small>
        <select onchange="state.reportFilters.category=this.value;renderAdminTab()">
          <option value="all">All Categories</option>
          ${categoriesList.map((c) => `<option value="${esc(c)}" ${state.reportFilters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </div>
      <button class="btn btn-secondary btn-sm" style="margin-top:16px" onclick="state.reportFilters={from:'',to:'',status:'all',category:'all'};renderAdminTab()">Reset</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><span>Total Revenue</span><strong>${fmtEtb(r.kpis.totalRevenueEtb)}</strong></div>
      <div class="kpi-card blue"><span>Active Orders</span><strong>${r.kpis.activeOrders} <small style="font-size:0.75rem;color:var(--muted)">/ ${r.kpis.totalOrders}</small></strong></div>
      <div class="kpi-card violet"><span>Avg Order Value</span><strong>${fmtEtb(r.kpis.avgOrderValueEtb)}</strong></div>
      <div class="kpi-card amber"><span>Payment Success Rate</span><strong>${r.kpis.paymentSuccessRatePct}%</strong></div>
    </div>

    <div class="chart-grid">
      <div class="card"><h3>Daily Sales Revenue (ETB)</h3>${svgLineChart(r.salesByDay)}</div>
      <div class="card"><h3>Revenue by Category</h3>${svgBarChart(r.salesByCategory, 'category', 'revenueEtb', '#2563eb', (v) => fmtEtb(v))}</div>
      <div class="card"><h3>Orders by Status</h3>${svgBarChart(r.ordersByStatus, 'status', 'count', '#7c3aed', (v) => `${v} orders`)}</div>
      <div class="card"><h3>Sandbox Payment Success Rate</h3>${svgBarChart(r.salesByProvider, 'provider', 'successRatePct', '#f59e0b', (v) => `${v}%`)}</div>
    </div>

    <div class="card">
      <h3>Top Products by Revenue</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>Category</th><th>Units Sold</th><th>Revenue</th></tr></thead>
          <tbody>
            ${r.salesByProduct.slice(0, 8).map((p) => `<tr><td><strong>${esc(p.name)}</strong></td><td>${esc(p.category)}</td><td>${p.unitsSold}</td><td><strong>${fmtEtb(p.revenueEtb)}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderAdminOrders(container) {
  const res = await api('/api/orders');
  const orders = res.orders || [];
  container.innerHTML = `
    <div class="card table-wrap">
      <h3>All Customer Orders (${orders.length})</h3>
      <table>
        <thead><tr><th>Order #</th><th>Customer</th><th>City</th><th>Total</th><th>Status</th><th>Transition Status</th></tr></thead>
        <tbody>
          ${orders.map((o) => {
            const nextList = ALLOWED_NEXT[o.status] || [];
            return `
              <tr>
                <td><strong>${esc(o.orderNumber)}</strong><br><small style="color:var(--muted)"><code>${esc(o.trackingCode)}</code></small></td>
                <td>${esc(o.customerName)}<br><small style="color:var(--muted)">${esc(o.customerEmail)}</small></td>
                <td>${esc(o.shippingCity)}</td>
                <td><strong>${fmtEtb(o.totalEtb)}</strong></td>
                <td><span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span></td>
                <td>
                  ${nextList.length === 0 ? '<small style="color:var(--muted)">Terminal</small>' : nextList.map((ns) => `
                    <button class="btn ${ns === 'CANCELLED' ? 'btn-danger' : 'btn-secondary'} btn-sm" style="margin:2px" onclick="transitionOrder('${esc(o.id)}','${ns}')">→ ${ns}</button>
                  `).join('')}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function transitionOrder(orderId, nextStatus) {
  try {
    await api(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { status: nextStatus, note: `Updated by admin to ${nextStatus} via Dashboard` },
    });
    toast(`Order updated to ${nextStatus}. Notification event emitted!`);
    renderAdminTab();
    refreshUnreadCount();
  } catch (err) {
    toast(err.message, true);
  }
}

async function renderAdminCatalog(container) {
  const [res, catRes] = await Promise.all([
    api('/api/catalog/products'),
    api('/api/catalog/categories').catch(() => ({ categories: [] })),
  ]);
  const products = res.products || [];
  state.products = products;
  if ((catRes.categories || []).length) state.categories = catRes.categories;
  container.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <h3 style="margin:0">Product Catalogue (${products.length} items)</h3>
        <button class="btn btn-primary btn-sm" onclick="openProductEditModal()">+ New Product</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>SKU</th><th>Product Name</th><th>Category</th><th>Price (ETB)</th><th>Stock</th><th>Actions</th></tr></thead>
          <tbody>
            ${products.map((p) => `
              <tr>
                <td><code>${esc(p.sku)}</code></td>
                <td><strong>${esc(p.name)}</strong></td>
                <td>${esc(p.category)}</td>
                <td>${fmtEtb(p.priceEtb)}</td>
                <td><span class="status-pill ${p.stock <= 5 ? 'status-FAILED' : 'status-DELIVERED'}">${p.stock}</span></td>
                <td>
                  <button class="btn btn-secondary btn-sm" onclick="openProductEditModal('${esc(p.id)}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteProduct('${esc(p.id)}')">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openProductEditModal(productId = null) {
  const product = productId ? state.products.find((p) => p.id === productId) || null : null;
  const isEdit = Boolean(product);
  const dynamicCats = (state.categories || []).map((c) => c.category);
  const defaultCats = ['Coffee & Spices', 'Electronics', 'Fashion', 'Home & Living', 'Books'];
  const catOptions = Array.from(new Set([...defaultCats, ...dynamicCats, ...(product?.category ? [product.category] : [])]));
  openModal(
    isEdit ? 'Edit Product' : 'Create New Product',
    `
      <form onsubmit="saveProduct(event, '${isEdit ? esc(product.id) : ''}')">
        <div class="grid-2">
          <label class="field"><span>SKU</span><input name="sku" required value="${esc(product?.sku || '')}" placeholder="COF-NEW-100" /></label>
          <label class="field"><span>Category</span>
            <select name="category">
              ${catOptions.map((c) => `<option ${product?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </label>
        </div>
        <label class="field"><span>Product Name</span><input name="name" required value="${esc(product?.name || '')}" /></label>
        <label class="field"><span>Description</span><textarea name="description" rows="2" required>${esc(product?.description || '')}</textarea></label>
        <div class="grid-2">
          <label class="field"><span>Price (ETB)</span><input name="priceEtb" type="number" step="0.01" min="0" required value="${esc(product?.priceEtb ?? 1000)}" /></label>
          <label class="field"><span>Stock</span><input name="stock" type="number" min="0" required value="${esc(product?.stock ?? 20)}" /></label>
        </div>
        <button class="btn btn-primary btn-block" type="submit">${isEdit ? 'Save Changes' : 'Create Product'}</button>
      </form>
    `
  );
}

async function saveProduct(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = {
    sku: fd.get('sku'),
    category: fd.get('category'),
    name: fd.get('name'),
    description: fd.get('description'),
    priceEtb: Number(fd.get('priceEtb')),
    stock: Number(fd.get('stock')),
  };
  try {
    if (id) await api(`/api/catalog/products/${id}`, { method: 'PUT', body });
    else await api('/api/catalog/products', { method: 'POST', body });
    closeModal();
    toast(id ? 'Product updated.' : 'Product created.');
    renderAdminTab();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteProduct(id) {
  if (!confirm('Archive this product from the catalogue?')) return;
  try {
    await api(`/api/catalog/products/${id}`, { method: 'DELETE' });
    toast('Product archived.');
    renderAdminTab();
  } catch (err) {
    toast(err.message, true);
  }
}

async function renderAdminArchitecture(container) {
  const [sysRes, evRes] = await Promise.all([
    api('/api/system/status'),
    api('/api/events/log?limit=25'),
  ]);
  const svcs = sysRes.services || [];
  const events = evRes.events || [];

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><span>Total Components</span><strong>${sysRes.gateway.totalComponents}</strong></div>
      <div class="kpi-card blue"><span>Healthy Online</span><strong>${sysRes.gateway.healthyComponents} / ${sysRes.gateway.totalComponents}</strong></div>
      <div class="kpi-card violet"><span>Events Recorded</span><strong>${evRes.total}</strong></div>
      <div class="kpi-card amber"><span>Contracts</span><strong><a href="/api-docs" target="_blank">OpenAPI &amp; AsyncAPI</a></strong></div>
    </div>

    <h3>Component Topology (Provided &amp; Required Interfaces)</h3>
    <div class="component-grid" style="margin-bottom:22px">
      ${svcs.map((s) => `
        <div class="comp-card">
          <h4><span>${esc(s.name)}</span><span class="status-pill status-${esc(s.status)}">${esc(s.status)} · ${s.latencyMs}ms</span></h4>
          <div style="font-size:0.78rem;color:var(--muted);margin-bottom:6px">${esc(s.role || s.url)}</div>
          <div style="font-size:0.74rem"><strong>Provided Interfaces:</strong></div>
          <ul class="iface-list">${(s.providedInterfaces || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
          <div style="font-size:0.74rem"><strong>Required Interfaces:</strong></div>
          <ul class="iface-list">${(s.requiredInterfaces || ['None']).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
          <div style="font-size:0.73rem;color:var(--muted)">DB: ${esc(s.database || 'Stateless')}</div>
        </div>
      `).join('')}
    </div>

    <div class="card table-wrap">
      <h3>Live Event Bus Audit Log (AsyncAPI)</h3>
      ${events.length === 0 ? '<p style="color:var(--muted)">No events published yet in this session. Try placing an order or updating status!</p>' : `
        <table>
          <thead><tr><th>Event Type</th><th>Source</th><th>Deliveries</th><th>Correlation ID</th><th>Timestamp</th></tr></thead>
          <tbody>
            ${events.map((ev) => `
              <tr>
                <td><code>${esc(ev.eventType)}</code></td>
                <td>${esc(ev.source)}</td>
                <td>${ev.deliveries.map((d) => `<span class="status-pill ${d.status === 'delivered' ? 'status-healthy' : 'status-offline'}">${esc(d.subscriber)}: ${esc(d.status)}</span>`).join(' ')}</td>
                <td><small><code>${esc(String(ev.correlationId || '').slice(0, 12))}</code></small></td>
                <td>${fmtDate(ev.createdAt)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    </div>
  `;
}

// ---------------- Bootstrap ----------------
async function init() {
  renderHeader();
  if (state.token) {
    await Promise.all([refreshCart(), refreshUnreadCount()]);
  }
  renderShopView();
}

init();
