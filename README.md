# AbyssiniaMart — Component-Based E-Commerce Platform (Group 5 · P2)

> **Course:** SWEG5107 – Software Component Design  
> **University:** Addis Ababa Science and Technology University (Department of Software Engineering)  
> **Project Option:** **P2 – E-Commerce Platform** (6 Members · Submission Date: **28 December 2026**)  
> **Safety Notice:** 100% **synthetic data** and **sandbox/mock payments only** — never uses real money or live credentials.

AbyssiniaMart is a complete, independently deployable **9-component microservices e-commerce platform** demonstrating core Software Component Design principles: explicit provided/required interfaces, OpenAPI 3.1 & AsyncAPI 3.0 contracts, database-per-component isolation, Strategy/Adapter reuse, full Checkout Saga compensation (stock release + payment refund), event-driven pub/sub messaging with retry, Docker packaging, automated testing, and runnable Python/Colab data analysis.

---

## Architecture at a Glance (9 Independent Components)

| Component | Port | Responsibility | Database |
|---|---|---|---|
| `api-gateway` | `3000` | Reverse proxy (`/api/*`), strips external `X-Internal-Key`, blocks internal-only routes, SPA host, `/api-docs`, live `/api/system/status` | Stateless |
| `auth-service` | `3001` | Registration, login, `scrypt` hashing, HS256 JWT (`alg`-checked), RBAC (`customer`, `admin`) | `auth.db` |
| `catalog-service` | `3002` | Product catalogue, search, category/price/stock filters, admin CRUD (incl. SKU edit), atomic stock reserve/release | `catalog.db` |
| `cart-service` | `3003` | Persistent shopping cart, VAT (15%), free delivery (ETB 5,000), Checkout Saga orchestrator (stock + refund rollback) | `cart.db` |
| `order-service` | `3004` | Order persistence, strict status state machine (cancel triggers stock release & refund), public tracking timeline | `orders.db` |
| `payment-adapter` | `3005` | Pluggable sandbox Strategy/Adapter (`chapa-sandbox`, `telebirr-sandbox`, `card-sandbox`), auth guard, idempotency, refunds | `payments.db` |
| `notification-service` | `3006` | Event consumer producing in-app alerts + simulated Email & SMS outbox logs | `notifications.db` |
| `report-service` | `3007` | Filtered cross-service REST KPI aggregator (orders + matching payments) + binary **PDF 1.4**, **Excel `.xlsx`**, and **CSV** exports | Stateless |
| `event-bus` | `3008` | Lightweight HTTP Pub/Sub mediator with pattern routing, 1 retry, and live audit log | `events.db` |

---

## Quick Start on Windows (Zero External Dependencies!)

**Prerequisite:** Node.js **v22+** (`node --version`).

### Option A — One-Click Launcher
Double-click **`start.bat`** inside this folder.

### Option B — PowerShell Command
```powershell
npm.cmd start
```
*(If PowerShell blocks `npm.ps1`, use `npm.cmd` or run `node --no-warnings scripts/start-all.mjs` directly.)*

All 9 components start automatically, pass `/health` checks, and seed synthetic Ethiopian demo data (**14 products, 6 synthetic customers, 58 historical orders, 65 sandbox payment transactions**).

- **Storefront UI:** <http://localhost:3000>
- **Interactive API Explorer (OpenAPI/AsyncAPI):** <http://localhost:3000/api-docs>
- **Live Component Health JSON:** <http://localhost:3000/api/system/status>
- **Demo Customer:** `customer@abyssiniamart.et` / `Customer@123`
- **Demo Admin:** `admin@abyssiniamart.et` / `Admin@123`
- **Sample Tracking Code:** `ABM-2026-10001` or `TRK-DEMO-001`

### Option C — Docker Compose (Linux / Docker Desktop)
```bash
docker compose up --build
```
*(Includes non-root `USER node` images, compose healthchecks with `condition: service_healthy`, and a one-shot idempotent `seeder` container.)*

---

## Running Automated Tests & Quality Checks

```powershell
# Syntax check across all 33 JS/MJS files
node scripts/check-syntax.mjs

# Unit + Contract Parity + Full 9-Service End-to-End Integration Tests (16 tests)
node --no-warnings --test tests/unit/*.test.js tests/integration/*.test.js
```

---

## Tool Outputs (Section 3 Requirements)

1. **GitHub + GitHub Actions CI:** [github.com/Amirabdela/AbyssiniaMart](https://github.com/Amirabdela/AbyssiniaMart), `.github/workflows/ci.yml`, `.github/pull_request_template.md`.
2. **Python (`pandas`/`NumPy`/`matplotlib`) + Google Colab:**
   - Runnable notebook (7 executed cells with inline plotting code): [`analytics/ecommerce_sales_analysis.ipynb`](analytics/ecommerce_sales_analysis.ipynb)
   - Reproducible script: `python analytics/analyze_sales.py`
   - Exported datasets: `analytics/data/` (CSV + multi-sheet `.xlsx`)
   - See [Google Colab Analytics](#google-colab-analytics) below.
3. **Visio-Structured Workflows (Supporting PNGs):** `docs/diagrams/uml-component-diagram.png` and `workflow-1` through `workflow-4`.
4. **Jira / Trello Backlog (Supporting CSV):** `tools/jira-trello/sprint-backlog.csv` (**87 story points**, 6 members) and `docs/diagrams/sprint-burndown.png`.

---

## Google Colab Analytics

The analytics notebook and exported datasets are shared on Google Drive:

1. **Google Drive Analytics Folder:** [https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link](https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link)
2. **Open Notebook in Google Colab:** [https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing](https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing)
- **Local Notebook Copy:** [`analytics/ecommerce_sales_analysis.ipynb`](analytics/ecommerce_sales_analysis.ipynb)

This notebook uses Python (`pandas`, `NumPy`, `matplotlib`, optional `seaborn`) to analyze **synthetic e-commerce orders, products, payments, and sales data**—covering continuous 44-day daily revenue trends, category and product performance, order status distribution, payment-to-revenue reconciliation, sandbox gateway success rates, and low-stock audit thresholds (`<=5` critical vs `<=10` watch).

---

## Documentation & Presentation Deliverables

- **Project Report:** [`docs/Project_Documentation_Group5_P2.docx`](docs/Project_Documentation_Group5_P2.docx) *(and [`docs/Project_Documentation_Group5_P2.pdf`](docs/Project_Documentation_Group5_P2.pdf))*
- **15-Minute Interactive Slides:** [`docs/Presentation_Group5_P2.html`](docs/Presentation_Group5_P2.html) *(press `N` for Speaker Notes, `P` to print PDF)*
- **Speaker Notes & Live Demo Script:** [`docs/Speaker_Notes_And_Live_Demo_Script.md`](docs/Speaker_Notes_And_Live_Demo_Script.md)
- **Interface Contracts:** [`contracts/openapi.yaml`](contracts/openapi.yaml) (**38 paths**, OpenAPI 3.1.0) & [`contracts/asyncapi.yaml`](contracts/asyncapi.yaml) (**7 channels / 14 operations**, AsyncAPI 3.0.0)
- **Tool Plan:** [`tools/tool-plan.md`](tools/tool-plan.md)
- **Academic Honesty & Reuse Citations:** [`tools/academic-honesty-and-citations.md`](tools/academic-honesty-and-citations.md)

---

## Academic Honesty & Citations
All reused components, standards, open-source libraries, and AI assistance used during scaffolding are transparently documented in [`tools/academic-honesty-and-citations.md`](tools/academic-honesty-and-citations.md) and Section 7.1 of the report.
