# 15-Minute Presentation Script, Speaker Notes & Live Demo Checklist

**Project:** Group 5 – **P2: E-Commerce Platform (AbyssiniaMart)**  
**Course:** SWEG5107 – Software Component Design (AASTU)  
**Team (6 Members):** Ashenafi Mulugeta · Anna Abdiyu · Amir Abdela · Amanuel Yosef · Ayanaw Mengesha · Amanuel Wubishet  
**Submission Date:** 28 December 2026  
**Slides:** Open `docs/Presentation_Group5_P2.html` in Chrome/Edge (press **`N`** to toggle inline speaker notes, **`→`** / **`←`** to navigate).

---

## Time Allocation (15 Minutes Total)

| Time | Slide(s) | Presenter | Key Talking Points |
|---|---|---|---|
| `0:00 – 1:45` | Slides 1–2 | Ashenafi Mulugeta | Introduce Group 5 (6 members), P2 scope, 9 isolated components, safety rules (synthetic data + sandbox payments), and `auth-service` RBAC overview. |
| `1:45 – 3:00` | Slide 3 | Amir Abdela | Explain Tool Plan: **GitHub + Actions**, **Python (`pandas`/`NumPy`/`matplotlib`) + Google Colab**, plus supporting **Visio-structured PNG workflows** and **Jira/Trello 87-pt backlog CSV**. |
| `3:00 – 5:00` | Slides 4–5 | Anna Abdiyu | Present the **UML ball-and-socket component diagram** (Provided ◯ vs Required ⊂, database-per-component isolation) and `catalog-service` atomic inventory & SKU controls. |
| `5:00 – 7:00` | Slides 6–7 | Amanuel Yosef | Walk through the **Checkout Saga** sequence diagram (decline rollback + refund compensation), **Strategy/Adapter pattern** (`chapa-sandbox`, `telebirr-sandbox`, `card-sandbox`), idempotency keys, and **Chapter 5 reuse evaluation**. |
| `7:00 – 8:15` | Slide 8 | Ayanaw Mengesha | Highlight `order-service` state machine + cancellation compensation, `event-bus` Pub/Sub (1 retry, audit log), `notification-service` multi-channel outbox, and **38 OpenAPI paths + 7 AsyncAPI channels / 14 ops**. |
| `8:15 – 9:30` | Slide 9 | Amanuel Wubishet | Present `report-service` (filtered order + payment KPIs, PDF 1.4/XLSX/CSV) and **Python / Google Colab analytics** (ETB 1.23M active revenue, 58 orders, 89.2% payment success, +896.78 ETB/day 44-day slope, ETB 341.5k cancelled-paid reconciliation, low-stock `<=5` vs `<=10`). |
| `9:30 – 10:15` | Slide 10 | Amir Abdela | Show Docker packaging (9 non-root Dockerfiles + `docker-compose.yml` + seeder), GitHub Actions CI pipeline, and **16/16 automated tests passing (33 JS/MJS files)**. |
| `10:15 – 14:00` | Slide 11 | All 6 (Live Demo) | Execute the 5-step live demo below in the browser at `http://localhost:3000`. |
| `14:00 – 15:00` | Slide 12 | All 6 | Recap individual component ownership, disclose AI assistance honestly, and open for Q&A. |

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
- Click the **🔔 Bell icon** → show the newly arrived **`order.placed`** notification triggered via `event-bus:3008`!

### Step 4 — Public Order Tracking Timeline (25 sec)
- Click **Track Order** → paste the tracking code (or use `ABM-2026-10001`).
- Show the visual 5-step progress timeline and status history audit log.

### Step 5 — Admin Dashboard, Status Transition, Exports & Live Topology (80 sec)
- Sign out → sign in as **Admin** (`admin@abyssiniamart.et` / `Admin@123`).
- On **Sales Reports & Charts**, point out the KPIs, inline SVG charts, and filter bar (showing payment KPIs update with filters).
- Click **`⬇ Export PDF`** and **`⬇ Export Excel (.xlsx)`** and briefly open the downloaded file!
- Open **Orders Management** → advance the new order from `PAID` → `PROCESSING`.
- Open **Components & Event Bus** → show all **9/9 healthy components**, their **Provided/Required interfaces**, and the **live Event Bus audit log**!
- Finish on Tab 2 (`/api-docs`): click **"Try It"** on `/api/system/status` to prove the live OpenAPI contract works!

---

## Common Teacher Q&A Prep
- **Why SQLite instead of PostgreSQL?** Zero external daemon needed on a laptop demo while preserving *strict database-per-component isolation* (7 separate `.db` files). Note `node:sqlite` is experimental in Node 22 (run with `--no-warnings`).
- **How is the gateway secured against internal-key spoofing?** `api-gateway` strips any caller-supplied `X-Internal-Key` header and blocks internal-only routes (`/api/*/seed*`, `/release`, `/publish`, `/consume`) with HTTP 403; `POST /payments/charge` and `/refund` also require internal key or admin JWT.
- **Why does succeeded payment volume (ETB 1.57M) exceed active order revenue (ETB 1.23M)?** Historical seeded `CANCELLED` orders pre-dated the automatic cancellation refund flow; live cancellations now automatically release stock and refund the sandbox payment.
- **How does `event-bus` handle failures?** It awaits subscriber delivery (bounded timeout + 1 retry) so audit logs accurately capture delivery status in demos and tests; failed publishes degrade gracefully without losing the order transaction.
