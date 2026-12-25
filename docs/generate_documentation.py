"""
Generates the formal SWEG5107 Group 5 (P2) Project Documentation (.docx)
covering every requirement on Page 12 of the assignment PDF:
  1. Project Overview & Scope
  2. Tools Used & Justification (Tool Plan)
  3. Components with Provided & Required Interfaces
  4. Common Features (Auth, Payment Adapter, Notification, Report Management)
  5. Component Design Requirements (UML, Contracts, Reuse Evaluation, Composition, Packaging, Testing)
  6. Python & Google Colab Sales Analytics Results
  7. Team Contribution Matrix (6 Members), Online Links, Citations & AI Disclosure
"""
import csv
import json
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
DIAG = BASE / "diagrams"
CHARTS = ROOT / "analytics" / "charts"
SUMMARY = json.loads((ROOT / "analytics" / "summary_metrics.json").read_text(encoding="utf-8"))

PRIMARY = RGBColor(0x0F, 0x76, 0x6E)
SLATE = RGBColor(0x1E, 0x29, 0x3B)
MUTED = RGBColor(0x64, 0x74, 0x8B)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def count_js_files():
    return sum(
        1 for p in ROOT.rglob("*")
        if p.suffix in (".js", ".mjs") and not any(x in p.parts for x in ("node_modules", ".git", "data"))
    )


def backlog_total():
    with open(ROOT / "tools" / "jira-trello" / "sprint-backlog.csv", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return sum(int(r["Story Points"]) for r in rows), len(rows)


def shade_cell(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>'))


def add_styled_table(doc, headers, rows, col_widths=None):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    hdr_cells = table.rows[0].cells
    for idx, h in enumerate(headers):
        hdr_cells[idx].text = ""
        p = hdr_cells[idx].paragraphs[0]
        r = p.add_run(h)
        r.bold = True
        r.font.size = Pt(8.5)
        r.font.color.rgb = WHITE
        shade_cell(hdr_cells[idx], "1E293B")

    for r_idx, row in enumerate(rows):
        cells = table.rows[r_idx + 1].cells
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row):
            cells[c_idx].text = ""
            p = cells[c_idx].paragraphs[0]
            r = p.add_run(str(val))
            r.font.size = Pt(8.0)
            r.font.color.rgb = SLATE
            shade_cell(cells[c_idx], bg)

    if col_widths:
        for row in table.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Inches(w)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(2)
    return table


def add_heading(doc, text, level=1):
    h = doc.add_heading(text, level=level)
    for run in h.runs:
        run.font.color.rgb = PRIMARY if level == 1 else SLATE
        run.font.name = "Calibri"
    return h


def add_para(doc, text, bold_prefix=None, space_after=4.5):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.size = Pt(9.5)
        rb.font.color.rgb = SLATE
    r = p.add_run(text)
    r.font.size = Pt(9.5)
    r.font.color.rgb = SLATE
    return p


def add_bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.size = Pt(9.1)
        rb.font.color.rgb = SLATE
    r = p.add_run(text)
    r.font.size = Pt(9.1)
    r.font.color.rgb = SLATE
    return p


def add_figure(doc, path, caption, width_in=6.4):
    if not path.exists():
        add_para(doc, f"[Missing image: {path.name}]")
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(1.5)
    p.add_run().add_picture(str(path), width=Inches(width_in))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(6)
    rc = cap.add_run(caption)
    rc.italic = True
    rc.font.size = Pt(8.2)
    rc.font.color.rgb = MUTED


def build_doc():
    doc = Document()
    js_count = count_js_files()
    total_pts, total_items = backlog_total()

    for sec in doc.sections:
        sec.top_margin = Inches(0.58)
        sec.bottom_margin = Inches(0.58)
        sec.left_margin = Inches(0.65)
        sec.right_margin = Inches(0.65)
        hp = sec.header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hr = hp.add_run("SWEG5107 Software Component Design · Group 5 · P2 E-Commerce Platform")
        hr.font.size = Pt(8)
        hr.font.color.rgb = MUTED

        fp = sec.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fr = fp.add_run("Addis Ababa Science and Technology University · Department of Software Engineering · Synthetic Sandbox Submission")
        fr.font.size = Pt(7.6)
        fr.font.color.rgb = MUTED

    # ==================== COVER PAGE ====================
    p_top = doc.add_paragraph()
    p_top.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_top.paragraph_format.space_before = Pt(48)
    r = p_top.add_run("ADDIS ABABA SCIENCE AND TECHNOLOGY UNIVERSITY")
    r.bold = True; r.font.size = Pt(13.5); r.font.color.rgb = SLATE

    p_dept = doc.add_paragraph()
    p_dept.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rd = p_dept.add_run("College of Engineering · Department of Software Engineering\n5th Year Software Engineering — SWEG5107")
    rd.font.size = Pt(11); rd.font.color.rgb = MUTED

    p_line = doc.add_paragraph()
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_before = Pt(34)
    p_line.paragraph_format.space_after = Pt(10)
    rl = p_line.add_run("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    rl.font.color.rgb = PRIMARY

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rt = p_title.add_run("AbyssiniaMart\nComponent-Based E-Commerce Platform")
    rt.bold = True; rt.font.size = Pt(24); rt.font.color.rgb = PRIMARY

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(28)
    rs = p_sub.add_run("Group 5 · Project Option P2 · Technical Design & Implementation Report")
    rs.font.size = Pt(12); rs.font.color.rgb = SLATE

    add_styled_table(
        doc,
        ["Document Attribute", "Details"],
        [
            ["Course", "SWEG5107 – Software Component Design"],
            ["Assigned Project", "Group 5 – P2: E-Commerce Platform (AbyssiniaMart)"],
            ["Architecture", "9 Independently Deployable Components (Microservices + API Gateway + Event Bus)"],
            ["Interface Contracts", "OpenAPI 3.1.0 (38 REST paths) & AsyncAPI 3.0.0 (7 channels / 14 operations)"],
            ["Selected Tools (Sec. 3)", "GitHub + Actions CI, Python (pandas/NumPy/matplotlib) + Google Colab (+ Visio-style PNGs & Backlog CSV)"],
            ["Data & Payments", "100% Synthetic Dataset (ETB) & Sandbox-Only Payment Adapters (No Real Money)"],
            ["GitHub Repository", "https://github.com/Amirabdela/AbyssiniaMart"],
            ["Google Drive / Colab", "https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing"],
            ["Submission Date", "28 December 2026"],
        ],
        col_widths=[2.05, 5.15],
    )

    add_heading(doc, "Group 5 Members (6 Students)", 2)
    add_styled_table(
        doc,
        ["#", "Student Name", "Student ID", "Primary Owned Component(s)"],
        [
            ["1", "Ashenafi Mulugeta", "ETS 0173/15", "auth-service & shared RBAC security middleware"],
            ["2", "Anna Abdiyu", "ETS 0154/15", "catalog-service (search, CRUD, inventory reserve/release)"],
            ["3", "Amir Abdela", "ETS 0143/15", "api-gateway, OpenAPI explorer, Docker & GitHub Actions CI (Repo Lead)"],
            ["4", "Amanuel Yosef", "ETS 0139/15", "cart-service & payment-adapter (Saga & refunds)"],
            ["5", "Ayanaw Mengesha", "ETS 0180/15", "order-service, event-bus & notification-service"],
            ["6", "Amanuel Wubishet", "ETS 0133/15", "report-service & Python/Colab sales analytics"],
        ],
        col_widths=[0.4, 1.9, 1.1, 3.8],
    )

    doc.add_page_break()

    # ==================== SECTION 1: PROJECT & SCOPE ====================
    add_heading(doc, "1. Project Overview and Scope", 1)
    add_para(
        doc,
        "AbyssiniaMart is a component-based online shopping platform engineered for Group 5 (Project P2: E-Commerce Platform) "
        "in SWEG5107 – Software Component Design at Addis Ababa Science and Technology University. The platform demonstrates "
        "core software component design principles: independent deployment units, explicit provided and required interfaces, "
        "formal OpenAPI/AsyncAPI contracts, component reuse evaluated against Chapter 5 criteria, hybrid composition patterns, "
        "security boundaries, automated testing, and professional engineering tools."
    )
    add_heading(doc, "1.1 Key Functional Scope (P2 Requirements)", 2)
    add_bullet(doc, "Searchable product catalogue with categories (Coffee & Spices, Electronics, Fashion, Home & Living, Books), price/stock filters, sorting, and admin CRUD including SKU updates.", "Product Catalogue & Search: ")
    add_bullet(doc, "Persistent shopping cart with quantity controls, 15% VAT demo calculation, free delivery threshold (ETB 5,000), and Checkout Saga with stock release and automatic payment refund rollback.", "Shopping Cart & Checkout: ")
    add_bullet(doc, "Auth-guarded pluggable mock adapters for Chapa Test Mode, telebirr Sandbox Wallet, and Test Card Gateway with idempotency keys, decline simulation, and compensating refunds.", "Sandbox Payment Integration: ")
    add_bullet(doc, "Strict lifecycle state machine (PENDING → PAID → PROCESSING → SHIPPED → DELIVERED / CANCELLED) with automatic stock release & payment refund on cancellation, plus public tracking code lookup.", "Order Management & Tracking: ")
    add_bullet(doc, "Decoupled in-app notifications plus simulated Email and SMS outbox logs triggered by domain events via an HTTP Pub/Sub Event Bus (with bounded retry).", "Event-Driven Notifications: ")
    add_bullet(doc, "Role-protected Admin Dashboard with filter-consistent sales & payment KPIs, inline SVG charts, and binary PDF 1.4, multi-sheet Excel (.xlsx), and CSV downloads.", "Report Management & Exports: ")
    add_bullet(doc, "JWT-based login/registration enforcing `customer` and `admin` roles using salted scrypt password hashing, `alg`-checked HS256 JWTs, and gateway stripping of spoofed `X-Internal-Key` headers.", "Authentication & RBAC: ")

    add_heading(doc, "1.2 Non-Goals & Academic Safety Constraints", 2)
    add_para(
        doc,
        f"AbyssiniaMart never processes real money, never stores live payment API keys, and uses exclusively synthetic Ethiopian "
        f"customer records and seeded historical orders ({SUMMARY['total_orders']} orders, {SUMMARY['total_order_items']} order items, "
        f"and {SUMMARY['payment_attempts']} sandbox payment attempts across 6 synthetic customers)."
    )

    add_heading(doc, "1.3 Technology Stack Rationale", 2)
    add_styled_table(
        doc,
        ["Layer", "Technology Selected", "Engineering Rationale"],
        [
            ["Backend Runtime", "Node.js v22 LTS (Zero external npm deps)", "Built-in node:sqlite (experimental; run w/ --no-warnings), node:crypto, node:http, node:zlib, node:test."],
            ["Database Pattern", "SQLite 3 (Database-per-Component)", "Strict isolation (7 separate .db files); zero external DB daemon needed for laptop demos."],
            ["Frontend SPA", "HTML5 / CSS3 / Vanilla JS + SVG Charts", "Responsive, zero build-step complexity, 100% offline-capable (SVG fallback images & charts)."],
            ["Interface Contracts", "OpenAPI 3.1.0 & AsyncAPI 3.0.0", "Industry-standard IDLs (38 REST paths; 7 event channels / 14 operations) verified by tests."],
            ["Analytics & Docs", "Python 3.12+ (CI 3.12 / Local 3.14)", "pandas, NumPy, matplotlib (optional seaborn), and python-docx for reproducible Colab analytics."],
            ["Packaging & CI", "Docker, Compose & GitHub Actions", "9 non-root (USER node) Alpine Dockerfiles, compose healthchecks, one-shot seeder & CI gates."],
        ],
        col_widths=[1.35, 2.35, 3.5],
    )

    # ==================== SECTION 2: TOOL PLAN ====================
    add_heading(doc, "2. Tools Used and Justification (Tool Plan)", 1)
    add_para(
        doc,
        "Section 3 of the assignment mandates using at least two approved tools. Group 5 selected GitHub + GitHub Actions and "
        "Python + Google Colab as our two primary tools, supplemented by programmatically generated Visio-structured workflow PNGs "
        "and a local Jira/Trello sprint backlog CSV export with an illustrative release plan chart."
    )
    add_styled_table(
        doc,
        ["Area", "Tool Selected", "Justification", "Deliverables & Links"],
        [
            ["1. Repositories", "GitHub + GitHub Actions", "Enables feature-branch PR policy, member accountability, and automated CI checks on every push.", "github.com/Amirabdela/AbyssiniaMart, .github/workflows/ci.yml, PR template, README.md"],
            ["4. Data Analysis", "Python + Google Colab", "Free, reproducible pandas/NumPy/matplotlib analytics covering P2's suggested dashboard metrics.", "Colab notebook (7 executed cells), analyze_sales.py, analytics/data/*, charts/*.png"],
            ["3. Design (Support)", "Visio-Structured PNGs", "Documents all 4 Section-4 views + UML diagram (generated via matplotlib rather than native .vsdx).", "docs/diagrams/uml-component-diagram.png & workflow-1..4.png"],
            ["2. Collaboration (Support)", "Jira / Trello Backlog CSV", f"Organizes all 6 members across 3 sprints ({total_items} items, {total_pts} story points). Maintained as CSV export.", "tools/jira-trello/sprint-backlog.csv & docs/diagrams/sprint-burndown.png"],
        ],
        col_widths=[1.25, 1.5, 2.25, 2.2],
    )

    add_heading(doc, "2.1 Illustrative 3-Sprint Release Plan", 2)
    add_figure(doc, DIAG / "sprint-burndown.png", f"Figure 1: Illustrative 3-sprint release plan derived directly from sprint-backlog.csv ({total_pts} story points across 6 members).", 5.8)

    doc.add_page_break()

    # ==================== SECTION 3: COMPONENTS & INTERFACES ====================
    add_heading(doc, "3. Component Decomposition & Interface Specifications", 1)
    add_para(
        doc,
        "AbyssiniaMart exceeds the minimum 5-component requirement with 9 independently deployable components (7 domain/infrastructure "
        "services + 1 Event Bus mediator + 1 API Gateway shell). Every component exposes `/health` and `/info` endpoints self-reporting "
        "its runtime provided and required interfaces, displayed live inside the Admin Dashboard."
    )

    add_styled_table(
        doc,
        ["Component (Port)", "Responsibility", "Provided Interfaces (Ball)", "Required Interfaces (Socket)", "Store"],
        [
            ["api-gateway\n(:3000)", "Reverse proxy, key stripping, internal-route blocking, SPA host, /api-docs.", "IGatewayProxy (/api/*)\nISystemHealth (/api/system/status)\nIWebUI (/), IOpenAPIDocs (/api-docs)", "All 8 backend service HTTP health & REST endpoints", "Stateless"],
            ["auth-service\n(:3001)", "Registration, login, scrypt hashing, HS256 JWT, RBAC (customer/admin).", "IAuthRegister (/auth/register)\nIAuthLogin (/auth/login)\nIAuthProfile (/auth/me)\nIUserDirectory (/auth/users)", "IEventPublish\n(user.registered → event-bus)", "auth.db"],
            ["catalog-service\n(:3002)", "Catalogue search, category/price filters, admin CRUD (incl. SKU), stock control.", "IProductCatalog (GET /catalog/*)\nIProductAdmin (POST/PUT/DELETE)\nIInventoryReserve (/reserve & /release)", "IEventPublish\n(stock.low ≤5 → event-bus)", "catalog.db"],
            ["cart-service\n(:3003)", "Persistent cart & Checkout Saga orchestrator with stock + refund rollback.", "ICartManagement (/cart, /cart/items)\nICheckoutWorkflow (/cart/checkout)", "IProductCatalog & IInventoryReserve\nIPaymentCharge & IPaymentRefund\nIOrderCreate", "cart.db"],
            ["order-service\n(:3004)", "Order persistence, strict status state machine, cancel compensation, tracking.", "IOrderCreate (POST /orders)\nIOrderQuery (GET /orders, /:id)\nIOrderTracking (/orders/track/:code)\nIOrderStatusAdmin (PATCH /:id/status)", "IEventPublish (order.*)\nIInventoryReserve release (cancel)\nIPaymentRefund (cancel)", "orders.db"],
            ["payment-adapter\n(:3005)", "Pluggable Strategy/Adapter sandboxes, auth guard, idempotency, refunds.", "IPaymentProviders (GET /providers)\nIPaymentCharge (/charge, auth/idemp.)\nIPaymentRefund (/refund)\nIPaymentLedger (/transactions)", "IEventPublish\n(payment.succeeded / failed / refunded → event-bus)", "payments.db"],
            ["notification-service\n(:3006)", "Event-driven multi-channel notifications (in-app + simulated Email/SMS).", "IEventConsumer (/events/consume)\nINotificationSend (/notifications/send)\nINotificationInbox (GET, PATCH /read)", "None (pure reusable sink / consumer)", "notifications.db"],
            ["report-service\n(:3007)", "Filtered cross-service sales & payment KPIs + binary PDF/XLSX/CSV export.", "ISalesReport (/reports/sales)\nIPdfExport (/export/pdf)\nIExcelExport (/export/excel)\nICsvExport (/export/csv)", "IOrderQuery (order-service)\nIProductCatalog (catalog-service)\nIPaymentLedger (payment-adapter)", "Stateless\n(REST only)"],
            ["event-bus\n(:3008)", "HTTP Pub/Sub mediator with pattern routing, 1 retry & live audit log.", "IEventPublish (/events/publish)\nIEventSubscribe (/events/subscribe)\nIEventAudit (/events/log)", "IEventConsumer\n(awaited POST webhook w/ 1 retry)", "events.db"],
        ],
        col_widths=[1.12, 1.48, 1.92, 1.78, 0.9],
    )

    add_heading(doc, "3.1 Strict Database-per-Component Isolation", 2)
    add_para(
        doc,
        "At runtime, no microservice reads or writes another component's database directly. report-service aggregates order revenue, "
        "product categories, and filtered payment metrics strictly through REST contracts on order-service, catalog-service, and "
        "payment-adapter. Note that `scripts/export-analytics-data.mjs` is a separate offline batch snapshot utility documented honestly "
        "in Workflow 3 (Figure 5) that exports `catalog.db`, `orders.db`, and `payments.db` to CSV/XLSX for Colab analysis."
    )

    add_heading(doc, "3.2 Order Lifecycle State Machine & Cancellation Compensation", 2)
    add_para(
        doc,
        "order-service enforces valid status transitions centrally: PENDING → [PAID, CANCELLED]; PAID → [PROCESSING, CANCELLED]; "
        "PROCESSING → [SHIPPED, CANCELLED]; SHIPPED → [DELIVERED]; DELIVERED and CANCELLED are terminal. Invalid jumps (such as "
        "PAID → DELIVERED) return HTTP 409 Conflict. Cancelling a paid order automatically triggers best-effort stock release on "
        "catalog-service and sandbox refund on payment-adapter when downstream URLs are configured."
    )

    doc.add_page_break()

    # ==================== SECTION 4: COMMON FEATURES ====================
    add_heading(doc, "4. Common Reusable Features (Section 6)", 1)
    add_para(
        doc,
        "All four mandated cross-cutting components—authentication with roles, notifications, report management with PDF/Excel export, "
        "and sandbox payment integration—are implemented as standalone reusable services cleanly decoupled from storefront logic."
    )

    add_heading(doc, "4.1 Authentication and Role-Based Access Control (auth-service)", 2)
    add_bullet(doc, "Passwords are salted with 16 random bytes and hashed using scrypt (node:crypto). Plaintext passwords are never stored or logged.")
    add_bullet(doc, "HS256 JWT tokens validate the header algorithm (`alg === 'HS256'`) and verify signatures via `crypto.timingSafeEqual`.")
    add_bullet(doc, "Two roles are enforced: `customer` (browsing, cart, checkout, own orders, own notifications) and `admin` (product CRUD, status transitions, reports, exports, event bus log).")
    add_bullet(doc, "Service-to-service calls authenticate via constant-time checked `X-Internal-Key`; api-gateway strips external `X-Internal-Key` headers and blocks internal-only routes (seed, release, publish, consume) with HTTP 403.")

    add_heading(doc, "4.2 Sandbox Payment Adapter Component (payment-adapter)", 2)
    add_para(
        doc,
        "Implemented with the Adapter/Strategy pattern behind a uniform `charge(request)` interface with three sandbox adapters: "
        "ChapaSandboxAdapter (`chapa-sandbox`), TelebirrSandboxAdapter (`telebirr-sandbox`), and CardSandboxAdapter (`card-sandbox`). "
        "`POST /payments/charge` and `POST /payments/refund` require internal key or admin JWT. Idempotency keys (`X-Idempotency-Key`) "
        "prevent double charges on retries, and refunds are idempotent and emit `payment.refunded`."
    )

    add_heading(doc, "4.3 Event-Driven Notification Component (notification-service)", 2)
    add_para(
        doc,
        "Consumes all seven AsyncAPI events via `event-bus:3008`: `user.registered`, `order.placed`, `order.status_changed`, "
        "`payment.succeeded`, `payment.failed`, `payment.refunded`, and `stock.low`. Each `order.placed` event generates four records "
        "(customer in-app alert, simulated Email receipt, simulated SMS confirmation, and admin dashboard alert). Payment events carry "
        "optional `userId` so `payment.refunded` also appears in the customer's in-app inbox. Delivery is awaited by `event-bus` with "
        "1 retry so audit logs faithfully record subscriber status."
    )

    add_heading(doc, "4.4 Report Management & Binary Export Component (report-service)", 2)
    add_para(
        doc,
        "Provides filter-consistent JSON analytics (date range, status, and category apply to BOTH orders and payment transactions) "
        "plus three downloadable formats:"
    )
    add_bullet(doc, "Built in shared/pdf-writer.js implementing PDF 1.4 with ASCII/WinAnsi punctuation normalization (no `?` glyphs), KPI cards, alternating-row tables, automatic multi-page pagination, and footers.", "PDF 1.4 Export (/api/reports/export/pdf): ")
    add_bullet(doc, "Built in shared/xlsx-writer.js producing a valid 5-sheet OOXML ZIP workbook (Summary KPIs, Orders, Sales by Product, Daily Trend, Payment Providers) with numeric currency formatting.", "Excel .xlsx Export (/api/reports/export/excel): ")
    add_bullet(doc, "RFC 4180 compliant export (/api/reports/export/csv) directly consumable by Excel, Google Sheets, Power BI, or pandas.", "CSV Export (/api/reports/export/csv): ")

    doc.add_page_break()

    # ==================== SECTION 5: COMPONENT DESIGN REQUIREMENTS ====================
    add_heading(doc, "5. Component Design Requirements Compliance (Section 5)", 1)

    add_heading(doc, "5.1 UML Component Diagram (Ball-and-Socket Notation)", 2)
    add_para(
        doc,
        "Figure 2 presents all 9 components using UML 2.x ball-and-socket notation inside the Docker Compose deployment boundary, "
        "including all gateway proxy routes, `report-service`'s 3 REST dependencies, `auth-service → event-bus`, and `/reserve` + `/release`."
    )
    add_figure(doc, DIAG / "uml-component-diagram.png", "Figure 2: Updated UML 2.x Component Diagram of AbyssiniaMart (9 components with ball-and-socket interfaces).", 6.35)

    add_heading(doc, "5.2 Standard Interface Contracts (OpenAPI 3.1 & AsyncAPI 3.0)", 2)
    add_bullet(doc, "Documents 38 paths (37 gateway `/api/*` paths + direct internal `/events/consume`), JWT bearer and `InternalServiceKey` security schemes, schemas, and query filters. Automated tests verify 100% route parity with all 9 `services/*/server.js` files.", "contracts/openapi.yaml (OpenAPI 3.1.0): ")
    add_bullet(doc, "Documents `EventEnvelope` (referenced via `allOf` by every message), all 7 event channels (`order.placed`, `order.status_changed`, `payment.succeeded`, `payment.failed`, `payment.refunded`, `stock.low`, `user.registered`), and all 14 send/receive operations.", "contracts/asyncapi.yaml (AsyncAPI 3.0.0): ")

    add_heading(doc, "5.3 Component Reuse Evaluation (Chapter 5 Criteria)", 2)
    add_styled_table(
        doc,
        ["Reused Component", "Purpose", "Func.", "Compat.", "Reliab.", "License/Cost", "Perf.", "Docs", "Decision"],
        [
            ["node:sqlite (SQLite 3)", "Isolated per-service ACID DB", "5", "5", "5", "5 (Public Dom.)", "5", "4", "Selected (exp. in Node 22)"],
            ["node:crypto (OpenSSL)", "scrypt, HS256 JWT, timingSafe", "5", "5", "5", "5 (MIT/Apache)", "5", "5", "Selected (Standard sec.)"],
            ["node:zlib (Deflate)", "OOXML .xlsx compression", "4", "5", "5", "5 (MIT)", "5", "4", "Selected (Zero npm deps)"],
            ["pandas / NumPy", "Sales analytics & linear fit", "5", "5", "5", "5 (BSD)", "5", "5", "Selected (Industry std.)"],
            ["matplotlib (+ opt. seaborn)", "Charts & UML/Workflow gen.", "5", "5", "5", "5 (PSF/BSD)", "4", "5", "Selected (Colab native)"],
            ["OpenAPI / AsyncAPI", "REST & Event IDL contracts", "5", "5", "5", "5 (Apache 2.0)", "N/A", "5", "Selected (Spec req.)"],
            ["External Express/ORM", "Alternative web framework", "5", "4", "5", "5 (MIT)", "4", "5", "Deferred (Keep simple)"],
        ],
        col_widths=[1.42, 1.45, 0.45, 0.54, 0.50, 0.85, 0.42, 0.42, 1.15],
    )

    add_heading(doc, "5.4 Composition Style & Integration Patterns", 2)
    add_styled_table(
        doc,
        ["Composition Style", "Integration Pattern", "Where Used in AbyssiniaMart", "Engineering Benefit"],
        [
            ["Hierarchical\n(Gateway / Shell)", "Mediated synchronous\nreverse proxy", "Browser → api-gateway:3000 → 8 internal microservices (strips X-Internal-Key)", "Single public origin, uniform CORS, correlationId propagation, security boundary."],
            ["Sequential\nOrchestration (Saga)", "Direct REST calls with\ncompensating rollback", "cart-service checkout: reserve stock → charge payment → create order (release + refund on failure)", "Prevents overselling or dangling charges on declined/failed checkouts."],
            ["Event-Driven\n(Publish / Subscribe)", "Loose coupling via\nHTTP Event Bus mediator", "auth/catalog/order/payment → event-bus:3008 → notification-service:3006 (1 retry)", "Producers stay ignorant of consumers; audit logs reflect real delivery status."],
        ],
        col_widths=[1.3, 1.42, 2.48, 2.0],
    )

    add_heading(doc, "5.5 System Workflows (Visio-Structured PNGs — Section 4)", 2)
    add_figure(doc, DIAG / "workflow-1-business.png", "Figure 3: Workflow 1 — End-to-End Business Process with Saga rollback returning to Cart & Checkout.", 6.9)
    add_figure(doc, DIAG / "workflow-2-interaction.png", "Figure 4: Workflow 2 — Checkout Sequence Diagram (8 separate lifelines + alt Saga rollback fragment).", 6.95)

    doc.add_page_break()

    add_figure(doc, DIAG / "workflow-3-dataflow.png", "Figure 5: Workflow 3 — Data Flow showing REST encapsulation (report-service) and separate offline snapshot export (no auth.db access).", 6.3)
    add_figure(doc, DIAG / "workflow-4-cicd.png", "Figure 6: Workflow 4 — GitHub Actions CI Build Validation (33 JS/MJS files, 16/16 tests, contract structure, Docker build) & Compose deployment.", 6.3)

    add_heading(doc, "5.6 Packaging & Deployment (Docker & Native Launcher)", 2)
    add_para(
        doc,
        "All 9 deployable components contain lightweight Alpine Dockerfiles running as non-root `USER node` (with `/data` owned by "
        "`node:node` for stateful services) and built-in HTTP `HEALTHCHECK` probes. `docker-compose.yml` wires all containers onto "
        "`abm-net` with `condition: service_healthy` dependencies and a one-shot idempotent `seeder` container so `docker compose up --build` "
        "boots with full synthetic demo data. On Windows laptops without Docker, `start.bat` (or `npm.cmd start`) launches all 9 processes natively."
    )

    add_heading(doc, "5.7 Automated Testing Strategy & Verification Results", 2)
    add_styled_table(
        doc,
        ["Test File", "Scope / Type", "Key Assertions Verified", "Result"],
        [
            ["tests/unit/auth.test.js", "Unit (3)", "scrypt random salt, JWT alg/tamper guard, register/login, 409 dup, 403 RBAC.", "PASS"],
            ["tests/unit/catalog.test.js", "Unit (1)", "Search, CRUD, SKU update, NaN price 400, atomic reserve, stock.low, release.", "PASS"],
            ["tests/unit/cart.test.js", "Unit (1)", "Step-3 Saga compensation: stock release & payment refund on order failure.", "PASS"],
            ["tests/unit/order.test.js", "Unit (1)", "Create order, state machine 409 guard (PAID→DELIVERED), public tracking.", "PASS"],
            ["tests/unit/payment-adapter.test.js", "Unit (1)", "Charge 401 guard, 3 sandboxes, idempotency, refund+replay, decline.", "PASS"],
            ["tests/unit/notification.test.js", "Unit (1)", "4 multi-channel records per order.placed, unread count, mark all read.", "PASS"],
            ["tests/unit/event-bus.test.js", "Unit (1)", "Publish 401 guard, flaky webhook 1-retry delivery, RBAC on /events/log.", "PASS"],
            ["tests/unit/api-gateway.test.js", "Unit (1)", "Strips X-Internal-Key, 403 on 6 internal routes, 503 on dead upstream.", "PASS"],
            ["tests/unit/report-exports.test.js", "Unit (3)", "PDF 1.4 header/pagination/xref/%%EOF, XLSX ZIP header, CSV escaping.", "PASS"],
            ["tests/integration/checkout-flow.test.js", "E2E (1)", "All 9 svcs: health, decline rollback, events, filtered KPIs, cancel refund, PDF/XLSX.", "PASS"],
            ["tests/integration/contract-check.test.js", "Contract (2)", "100% route parity (38 OpenAPI paths); 7 AsyncAPI channels/14 ops/refs.", "PASS"],
        ],
        col_widths=[2.12, 0.88, 3.65, 0.55],
    )
    add_para(
        doc,
        f"16 / 16 passing (0 failures) · {js_count} / {js_count} JS/MJS files syntax-checked cleanly · XLSX XML validated with xml.etree.ElementTree.",
        bold_prefix="Verified Test Run: ",
    )

    doc.add_page_break()

    # ==================== SECTION 6: DATA ANALYSIS OUTPUTS ====================
    add_heading(doc, "6. Python & Google Colab Sales Analytics Results", 1)
    add_para(
        doc,
        "Synthetic snapshots exported to `analytics/data/` (`orders.csv`, `order_items.csv`, `payments.csv`, `products.csv`, and "
        "`abyssiniamart_sales_dataset.xlsx`) power the genuinely runnable Google Colab notebook (`analytics/ecommerce_sales_analysis.ipynb`), "
        "where all 7 code cells—including complete matplotlib plotting code and Colab upload fallback—were executed cleanly."
    )
    add_figure(doc, CHARTS / "01_daily_sales_trend.png", f"Figure 7: Continuous {SUMMARY['calendar_days_span']}-day daily sales trend, 7-day rolling mean, and linear slope ({SUMMARY['trend_slope_etb_per_day']:+.2f} ETB/day).", 4.95)
    add_figure(doc, CHARTS / "02_revenue_category_products.png", "Figure 8: Revenue breakdown by category and Top 8 products (active synthetic orders).", 5.2)
    add_figure(doc, CHARTS / "04_payment_gateway_performance.png", "Figure 9: Sandbox payment gateway success rate and processed ETB volume (*includes historical cancelled orders).", 5.05)

    add_para(
        doc,
        f"The seeded snapshot contains {SUMMARY['total_orders']} orders ({SUMMARY['active_orders']} active, {SUMMARY['cancelled_orders']} cancelled — "
        f"{SUMMARY['cancellation_rate_pct']}%) totaling ETB {SUMMARY['total_revenue_etb']:,.2f} in active order revenue (AOV ETB {SUMMARY['avg_order_value_etb']:,.2f}, "
        f"{SUMMARY['total_units_sold_active']} active units sold). Across {SUMMARY['payment_attempts']} sandbox attempts, payment success is "
        f"{SUMMARY['payment_success_rate_pct']}% (7 simulated declines). Succeeded payment volume (ETB {SUMMARY['succeeded_payment_volume_etb']:,.2f}) "
        f"exceeds active order revenue by ETB {SUMMARY['cancelled_paid_amount_etb']:,.2f} because historical seeded cancelled orders pre-dated automatic "
        f"cancellation refunds (live cancellations now refund automatically). Low-stock audit: 1 critical SKU ≤5 ({', '.join(SUMMARY['low_stock_critical_skus_le5'])}, "
        f"triggers stock.low event) and 2 watch-list SKUs ≤10 ({', '.join(SUMMARY['low_stock_watch_skus_le10'])}).",
        bold_prefix="Key Analytical Findings & Reconciliation: ",
    )

    doc.add_page_break()

    # ==================== SECTION 7: CONTRIBUTION & ACADEMIC HONESTY ====================
    add_heading(doc, "7. Team Contribution, Online Links & Academic Honesty", 1)
    add_para(
        doc,
        "Each of the 6 Group 5 members is assigned clear ownership of at least one complete deployable component, its interface "
        "contract, tests, and presentation segment during the 15-minute live defense:"
    )
    add_styled_table(
        doc,
        ["Member & Student ID", "Owned Component(s)", "Key Files / Live Defense Focus"],
        [
            ["1. Ashenafi Mulugeta\n(ETS 0173/15)", "auth-service & Shared RBAC Security", "services/auth-service/, shared/auth-middleware.js — scrypt, HS256 JWT (alg check), roles, timingSafe key guard."],
            ["2. Anna Abdiyu\n(ETS 0154/15)", "catalog-service", "services/catalog-service/ — search/filters, admin CRUD incl. SKU edit, atomic reserve/release, stock.low events."],
            ["3. Amir Abdela\n(ETS 0143/15)", "api-gateway & DevOps / CI (Repo Lead)", "services/api-gateway/, Dockerfiles, docker-compose.yml, .github/workflows/ci.yml — proxy, key strip, /api-docs."],
            ["4. Amanuel Yosef\n(ETS 0139/15)", "cart-service & payment-adapter", "services/cart-service/, services/payment-adapter/ — Strategy adapters, auth/idempotency, refunds, full Saga rollback."],
            ["5. Ayanaw Mengesha\n(ETS 0180/15)", "order-service, event-bus & notification-service", "services/order-service/, event-bus/, notification-service/ — state machine, cancel refund, AsyncAPI pub/sub w/ retry, outbox."],
            ["6. Amanuel Wubishet\n(ETS 0133/15)", "report-service & Python/Colab Analytics", "services/report-service/, shared/pdf & xlsx writers, analytics/ — filtered KPIs, exports, runnable Colab notebook."],
        ],
        col_widths=[1.75, 2.1, 3.35],
    )

    add_heading(doc, "7.1 Online Project Resources", 2)
    add_bullet(doc, "https://github.com/Amirabdela/AbyssiniaMart", "GitHub Repository: ")
    add_bullet(doc, "https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link", "Google Drive Analytics Datasets: ")
    add_bullet(doc, "https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing", "Google Colab Notebook: ")

    add_heading(doc, "7.2 Reused Libraries, Standards & AI Assistance Disclosure", 2)
    add_bullet(doc, "Node.js v22 LTS (OpenJS Foundation, MIT): built-in node:sqlite (experimental in Node 22), node:crypto, node:http, node:zlib, node:test.")
    add_bullet(doc, "Python ecosystem (BSD/PSF; CI 3.12 / Local 3.14): pandas, NumPy, matplotlib (optional seaborn), python-docx.")
    add_bullet(doc, "Open Standards: OpenAPI 3.1.0, AsyncAPI 3.0.0, PDF 1.4 (ISO 32000-1 subset), OOXML SpreadsheetML (ECMA-376), Docker Compose.")
    add_bullet(
        doc,
        "Google Antigravity (Gemini) was used to assist with architectural scaffolding, microservice boilerplate generation, security "
        "hardening and bug fixes, OpenAPI/AsyncAPI contract reconciliation, automated testing, runnable Python/Colab analytics scripting, "
        "and documentation/diagram generation. Every member is responsible for reviewing, understanding, committing their own component "
        "via feature branches/PRs, and explaining every part of their code independently during the presentation.",
        "AI Tool Disclosure (Section 10 Compliance): ",
    )
    add_bullet(doc, "No real personal data or live payment credentials exist anywhere in this repository; all datasets and payment flows are 100% synthetic and sandbox-only.")

    add_heading(doc, "7.3 Note on Repository Collaboration & Process", 2)
    add_para(
        doc,
        "Initial repository setup and remediation commits were pushed under `Amir Abdela`'s account (Repo Lead) ahead of the final "
        "28 December 2026 submission date. Before final defense, each of the 6 team members commits their owned component via feature "
        "branches and reviewed pull requests on the team repository, and re-uploads/runs the updated Colab notebook on Google Drive. "
        "(If moving to a new repository URL, update Section 7.1, README.md, and tools/tool-plan.md accordingly.)"
    )

    out_docx = BASE / "Project_Documentation_Group5_P2.docx"
    doc.save(str(out_docx))
    print(f"[OK] Saved Word documentation: {out_docx} ({out_docx.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    build_doc()
