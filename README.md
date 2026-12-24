# AbyssiniaMart — Component-Based E-Commerce Platform (Group 5 · P2)

> **Course:** SWEG5107 – Software Component Design  
> **University:** Addis Ababa Science and Technology University (Department of Software Engineering)  
> **Project Option:** **P2 – E-Commerce Platform**  
> **Safety Notice:** 100% **synthetic data** and **sandbox/mock payments only** — never uses real money or live credentials.

AbyssiniaMart is a complete, independently deployable **9-component microservices e-commerce platform** built to demonstrate core Software Component Design principles: explicit provided/required interfaces, OpenAPI 3.1 & AsyncAPI 3.0 contracts, database-per-component isolation, Strategy/Adapter reuse, Saga compensation rollback, event-driven pub/sub messaging, Docker packaging, automated testing, and Python/Colab data analysis.

---

## Architecture at a Glance (9 Independent Components)

| Component | Port | Responsibility | Database |
|---|---|---|---|
| `api-gateway` | `3000` | Reverse proxy (`/api/*`), modern responsive SPA host, `/api-docs` OpenAPI explorer, live `/api/system/status` | Stateless |
| `auth-service` | `3001` | Registration, login, `scrypt` hashing, HS256 JWT, RBAC (`customer`, `admin`) | `auth.db` |
| `catalog-service` | `3002` | Product catalogue, search, category/price/stock filters, admin CRUD, atomic stock reserve/release | `catalog.db` |
| `cart-service` | `3003` | Persistent shopping cart, VAT (15%), free delivery (ETB 5,000), Checkout Saga orchestrator | `cart.db` |
| `order-service` | `3004` | Order persistence, strict status state machine, public tracking timeline | `orders.db` |
| `payment-adapter` | `3005` | Pluggable sandbox Strategy/Adapter (`chapa-sandbox`, `telebirr-sandbox`, `card-sandbox`) + idempotency | `payments.db` |
| `notification-service` | `3006` | Event consumer producing in-app alerts + simulated Email & SMS outbox logs | `notifications.db` |
| `report-service` | `3007` | Cross-service REST KPI aggregator + binary **PDF 1.4**, **Excel `.xlsx`**, and **CSV** exports | Stateless |
| `event-bus` | `3008` | Lightweight HTTP Pub/Sub mediator with pattern routing and live audit log | `events.db` |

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

---

## Running Automated Tests & Quality Checks

```powershell
# Syntax check across all 30 JS/MJS files
node scripts/check-syntax.mjs

# Unit + Contract + Full 9-Service End-to-End Integration Tests (13 tests)
node --no-warnings --test tests/unit/*.test.js tests/integration/*.test.js
```

---

## Tool Outputs (Section 3 Requirements)

1. **GitHub + GitHub Actions CI:** `.github/workflows/ci.yml`, `.github/pull_request_template.md`, structured local Git history.
2. **Python (`pandas`/`NumPy`) + Google Colab:**
   - Executed notebook (with inline charts & outputs): [`analytics/ecommerce_sales_analysis.ipynb`](analytics/ecommerce_sales_analysis.ipynb)
   - Reproducible script: `python analytics/analyze_sales.py`
   - Exported datasets: `analytics/data/` (CSV + multi-sheet `.xlsx`)
   - See the [Google Colab Analytics](#google-colab-analytics) section below for the shared Google Drive folder link.
3. **Visio-Structured Workflows (Bonus — Section 4):** `docs/diagrams/uml-component-diagram.png` and `workflow-1` through `workflow-4`.
4. **Jira / Trello Backlog (Bonus):** `tools/jira-trello/sprint-backlog.csv` and `docs/diagrams/sprint-burndown.png`.

---

## Google Colab Analytics

The analytics notebook and exported datasets are shared on Google Drive:

1. **Google Drive Analytics Folder:** [https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link](https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link)
2. **Open Notebook in Google Colab:** [https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing](https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing)
- **Local Notebook Copy:** [`analytics/ecommerce_sales_analysis.ipynb`](analytics/ecommerce_sales_analysis.ipynb)

This notebook uses Python (`pandas`, `NumPy`, `matplotlib`, and `seaborn`) to clean, analyze, and visualize **synthetic e-commerce orders, products, payments, and sales data**—covering daily revenue trends, category and product performance, order status distribution, and sandbox payment gateway success rates.

---

## Documentation & Presentation Deliverables

- **8–12-Page Project Report:** [`docs/Project_Documentation_Group5_P2.docx`](docs/Project_Documentation_Group5_P2.docx) *(and `.pdf`)*
- **15-Minute Interactive Slides:** [`docs/Presentation_Group5_P2.html`](docs/Presentation_Group5_P2.html) *(press `N` for Speaker Notes, `P` to print PDF)*
- **Speaker Notes & Live Demo Script:** [`docs/Speaker_Notes_And_Live_Demo_Script.md`](docs/Speaker_Notes_And_Live_Demo_Script.md)
- **Interface Contracts:** [`contracts/openapi.yaml`](contracts/openapi.yaml) & [`contracts/asyncapi.yaml`](contracts/asyncapi.yaml)
- **Tool Plan:** [`tools/tool-plan.md`](tools/tool-plan.md)
- **Academic Honesty & Reuse Citations:** [`tools/academic-honesty-and-citations.md`](tools/academic-honesty-and-citations.md)

---

## Academic Honesty & Citations
All reused components, standards, open-source libraries, and AI assistance used during scaffolding are transparently documented in [`tools/academic-honesty-and-citations.md`](tools/academic-honesty-and-citations.md).
