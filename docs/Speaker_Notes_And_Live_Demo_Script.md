# 15-Minute Presentation Script, Speaker Notes & Live Demo Checklist

**Project:** Group 5 – **P2: E-Commerce Platform (AbyssiniaMart)**  
**Course:** SWEG5107 – Software Component Design (AASTU)  
**Slides:** Open `docs/Presentation_Group5_P2.html` in Chrome/Edge (press **`N`** to toggle inline speaker notes, **`→`** / **`←`** to navigate).

---

## Time Allocation (15 Minutes Total)

| Time | Slide(s) | Presenter | Key Talking Points |
|---|---|---|---|
| `0:00 – 2:00` | Slides 1–2 | Member 1 | Introduce Group 5, P2 scope, why we designed 9 isolated components, and safety rules (synthetic data + sandbox payments only). |
| `2:00 – 3:15` | Slide 3 | Member 1 | Explain our Tool Plan: **GitHub + Actions** and **Python (`pandas`/`NumPy`) + Google Colab**, plus bonus **Visio-style workflows** and **Jira/Trello 3-sprint backlog**. |
| `3:15 – 5:45` | Slides 4–5 | Member 2 | Present the **UML ball-and-socket component diagram**. Define Provided (◯) vs Required (⊂) interfaces and explain **database-per-component isolation**. |
| `5:45 – 7:45` | Slides 6–7 | Member 3 | Walk through the **Checkout Saga** sequence diagram, **Strategy/Adapter pattern** (`chapa-sandbox`, `telebirr-sandbox`, `card-sandbox`), idempotency keys, and **Chapter 5 reuse evaluation**. |
| `7:45 – 8:30` | Slide 8 | Member 4 | Highlight the 4 **common reusable components** (Auth/RBAC, Event-driven Notifications, Sandbox Payments, PDF/Excel Reports) and OpenAPI 3.1 + AsyncAPI 3.0 contracts. |
| `8:30 – 9:30` | Slide 9 | Member 5 | Present the **Python / Google Colab analytics** findings (ETB 1.23M synthetic revenue, 58 orders, 89.2% payment success rate, low-stock SKUs). |
| `9:30 – 10:15` | Slide 10 | Member 1 | Show Docker packaging (9 Dockerfiles + `docker-compose.yml`), GitHub Actions CI pipeline, and **13/13 automated tests passing**. |
| `10:15 – 14:00` | Slide 11 | All (Live Demo) | Execute the 5-step live demo below in the browser at `http://localhost:3000`. |
| `14:00 – 15:00` | Slide 12 | All | Recap individual component ownership, disclose AI assistance honestly, and open for Q&A. |

---

## Pre-Demo Setup (2 Minutes Before Presenting)
1. Double-click **`start.bat`** (or run `npm.cmd start` in PowerShell inside the project folder).
2. Confirm console shows **`[OK]`** for all **9 services** (ports `3000`–`3008`).
3. Open **two browser tabs**:
   - Tab 1: `http://localhost:3000` (Storefront)
   - Tab 2: `http://localhost:3000/api-docs` (OpenAPI 3.1 & AsyncAPI 3.0 Explorer)

---

## Step-by-Step Live Demo Script (3.5–4 Minutes)

### Step 1 — Product Catalogue & Search (30 sec)
- Show the hero banner and category pills.
- Click **Coffee & Spices**, then type `Yirgacheffe` in the search box.
- Note the current stock count (e.g., **48 in stock**) — remember it for Step 2!

### Step 2 — Customer Checkout & Saga Rollback Test (60 sec)
- Click the **Demo** button inside the hero panel (`customer@abyssiniamart.et` / `Customer@123`).
- Click **+ Cart** on *Yirgacheffe Washed Specialty Coffee (500g)*.
- Open **Cart** → change **Simulate Gateway Outcome** to **`Decline (Test Saga Stock Rollback!)`** → click Pay.
- Point out the red toast (**402 Payment Declined**), then refresh/check the product card — stock is **still 48** because `cart-service` called `/catalog/inventory/release`!

### Step 3 — Succeeding Checkout & Event-Driven Notifications (45 sec)
- Re-open **Cart** → choose **Chapa Test Mode (Sandbox)** + **`Succeed`** → click Pay.
- Copy the generated **Tracking Code** (`TRK-...`) from the confirmation modal.
- Click the **🔔 Bell icon** → show the newly arrived **`order.placed`** notification triggered asynchronously via `event-bus:3008`!

### Step 4 — Public Order Tracking Timeline (25 sec)
- Click **Track Order** → paste the tracking code (or use `ABM-2026-10001`).
- Show the visual 5-step progress timeline and status history audit log.

### Step 5 — Admin Dashboard, Status Transition, Exports & Live Topology (80 sec)
- Sign out → sign in as **Admin** (`admin@abyssiniamart.et` / `Admin@123`).
- On **Sales Reports & Charts**, point out the KPIs, inline SVG charts, and filter bar.
- Click **`⬇ Export PDF`** and **`⬇ Export Excel (.xlsx)`** and briefly open the downloaded PDF/Excel file!
- Open **Orders Management** → advance the new order from `PAID` → `PROCESSING`.
- Open **Components & Event Bus** → show all **9/9 healthy components**, their **Provided/Required interfaces**, and the **live Event Bus audit log**!
- Finish on Tab 2 (`/api-docs`): click **"Try It"** on `/api/system/status` to prove the live OpenAPI contract works!

---

## Common Teacher Q&A Prep
- **Why SQLite instead of PostgreSQL?** Zero external daemon needed on a student laptop demo while preserving *strict database-per-component isolation* (7 separate `.db` files). Each service can switch to PostgreSQL independently without touching callers.
- **How is the payment adapter reusable?** It implements the Strategy/Adapter pattern behind a single `charge(request)` contract. Replacing `ChapaSandboxAdapter` with live Chapa API calls changes only one class and environment variable.
- **What happens if `event-bus` crashes during checkout?** `shared/event-client.js` logs the failure and degrades gracefully so the core order/payment transaction is never lost.
- **Why no npm runtime packages?** Node.js 22 provides `node:sqlite`, `node:crypto`, `node:http`, `node:zlib`, and `node:test` natively — keeping the project tiny, fast, offline-safe, and easy for every 5th-year student to explain line-by-line.
