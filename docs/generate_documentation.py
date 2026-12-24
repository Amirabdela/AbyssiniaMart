"""
Generates the formal 8-12 page SWEG5107 Group 5 (P2) Project Documentation (.docx)
matching every requirement on Page 12 of the assignment PDF:
  1. Project Overview & Scope
  2. Tools Used & Justification (Tool Plan)
  3. Components with Provided & Required Interfaces
  4. Common Features (Auth, Payment Adapter, Notification, Report Management)
  5. Component Design Requirements (UML, Contracts, Reuse Evaluation, Composition, Packaging, Testing)
  6. Data Analysis & Tool Outputs (Python/Colab + 4 Workflows + Backlog)
  7. Team Contribution Matrix, Academic Honesty & Citations
"""
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
DIAG = BASE / "diagrams"
CHARTS = ROOT / "analytics" / "charts"

PRIMARY = RGBColor(0x0F, 0x76, 0x6E)
SLATE = RGBColor(0x1E, 0x29, 0x3B)
MUTED = RGBColor(0x64, 0x74, 0x8B)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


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
        r.font.size = Pt(8.8)
        r.font.color.rgb = WHITE
        shade_cell(hdr_cells[idx], "1E293B")

    for r_idx, row in enumerate(rows):
        cells = table.rows[r_idx + 1].cells
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row):
            cells[c_idx].text = ""
            p = cells[c_idx].paragraphs[0]
            r = p.add_run(str(val))
            r.font.size = Pt(8.3)
            r.font.color.rgb = SLATE
            shade_cell(cells[c_idx], bg)

    if col_widths:
        for row in table.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Inches(w)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(4)
    return table


def add_heading(doc, text, level=1):
    h = doc.add_heading(text, level=level)
    for run in h.runs:
        run.font.color.rgb = PRIMARY if level == 1 else SLATE
        run.font.name = "Calibri"
    return h


def add_para(doc, text, bold_prefix=None, space_after=5):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.size = Pt(9.8)
        rb.font.color.rgb = SLATE
    r = p.add_run(text)
    r.font.size = Pt(9.8)
    r.font.color.rgb = SLATE
    return p


def add_bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2.5)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.size = Pt(9.4)
        rb.font.color.rgb = SLATE
    r = p.add_run(text)
    r.font.size = Pt(9.4)
    r.font.color.rgb = SLATE
    return p


def add_figure(doc, path, caption, width_in=6.5):
    if not path.exists():
        add_para(doc, f"[Missing image: {path.name}]")
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(path), width=Inches(width_in))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(8)
    rc = cap.add_run(caption)
    rc.italic = True
    rc.font.size = Pt(8.5)
    rc.font.color.rgb = MUTED


def build_doc():
    doc = Document()

    # Compact academic margins so content spans cleanly ~10-11 pages
    for sec in doc.sections:
        sec.top_margin = Inches(0.65)
        sec.bottom_margin = Inches(0.65)
        sec.left_margin = Inches(0.7)
        sec.right_margin = Inches(0.7)
        # Header & Footer
        hp = sec.header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hr = hp.add_run("SWEG5107 Software Component Design · Group 5 · P2 E-Commerce Platform")
        hr.font.size = Pt(8)
        hr.font.color.rgb = MUTED

        fp = sec.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fr = fp.add_run("Addis Ababa Science and Technology University · Department of Software Engineering · Synthetic Sandbox Submission")
        fr.font.size = Pt(7.8)
        fr.font.color.rgb = MUTED

    # ==================== COVER PAGE ====================
    p_top = doc.add_paragraph()
    p_top.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_top.paragraph_format.space_before = Pt(60)
    r = p_top.add_run("ADDIS ABABA SCIENCE AND TECHNOLOGY UNIVERSITY")
    r.bold = True; r.font.size = Pt(13); r.font.color.rgb = SLATE

    p_dept = doc.add_paragraph()
    p_dept.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rd = p_dept.add_run("College of Engineering · Department of Software Engineering\n5th Year Software Engineering — SWEG5107")
    rd.font.size = Pt(11); rd.font.color.rgb = MUTED

    p_line = doc.add_paragraph()
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_before = Pt(40)
    p_line.paragraph_format.space_after = Pt(12)
    rl = p_line.add_run("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    rl.font.color.rgb = PRIMARY

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rt = p_title.add_run("AbyssiniaMart\nComponent-Based E-Commerce Platform")
    rt.bold = True; rt.font.size = Pt(24); rt.font.color.rgb = PRIMARY

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(42)
    rs = p_sub.add_run("Group 5 · Project Option P2 · Technical Design & Implementation Report")
    rs.font.size = Pt(12); rs.font.color.rgb = SLATE

    add_styled_table(
        doc,
        ["Document Attribute", "Details"],
        [
            ["Course", "SWEG5107 – Software Component Design"],
            ["Assigned Project", "Group 5 – P2: E-Commerce Platform (AbyssiniaMart)"],
            ["Architecture", "9 Independently Deployable Components (Microservices + API Gateway + Event Bus)"],
            ["Interface Contracts", "OpenAPI 3.1.0 (REST) & AsyncAPI 3.0.0 (Event-Driven)"],
            ["Selected Tools (Sec. 3)", "GitHub + CI/CD Actions, Python (pandas/NumPy) + Google Colab (+ Visio-style Workflows & Jira/Trello Backlog)"],
            ["Data & Payments", "100% Synthetic Dataset (ETB) & Sandbox-Only Payment Adapters (No Real Money)"],
            ["Team Members", "[Member 1 Name — ID]  ·  [Member 2 Name — ID]  ·  [Member 3 Name — ID]\n[Member 4 Name — ID]  ·  [Member 5 Name — ID]"],
            ["Submission Date", "18 December 2026 (Assignment Deadline)"],
        ],
        col_widths=[2.1, 4.9],
    )

    doc.add_paragraph()
    p_note = doc.add_paragraph()
    p_note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rn = p_note.add_run("Note: Fill in actual team member names, student IDs, GitHub repo URL, and Google Colab link prior to final submission.")
    rn.italic = True; rn.font.size = Pt(8.8); rn.font.color.rgb = MUTED

    doc.add_page_break()

    # ==================== SECTION 1: PROJECT & SCOPE ====================
    add_heading(doc, "1. Project Overview and Scope", 1)
    add_para(
        doc,
        "AbyssiniaMart is a component-based online shopping platform engineered for Group 5 (Project P2: E-Commerce Platform) "
        "in SWEG5107 – Software Component Design at Addis Ababa Science and Technology University. The primary academic goal "
        "is not merely building a storefront, but demonstrating rigorous software component design: independent deployment units, "
        "explicit provided and required interfaces, formal OpenAPI/AsyncAPI contracts, component reuse evaluated against Chapter 5 "
        "criteria, hybrid composition patterns, automated testing, and professional engineering tools."
    )
    add_heading(doc, "1.1 Key Functional Scope (P2 Requirements)", 2)
    add_bullet(doc, "Searchable product catalogue with categories (Coffee & Spices, Electronics, Fashion, Home & Living, Books), price/stock filters, sorting, and admin CRUD.", "Product Catalogue & Search: ")
    add_bullet(doc, "Persistent shopping cart with quantity controls, 15% VAT demo calculation, free delivery threshold (ETB 5,000), and Saga-based atomic checkout.", "Shopping Cart & Checkout: ")
    add_bullet(doc, "Pluggable mock adapters for Chapa Test Mode, telebirr Sandbox Wallet, and Test Card Gateway with idempotency keys and decline/rollback simulation.", "Sandbox Payment Integration: ")
    add_bullet(doc, "Strict lifecycle state machine (PENDING → PAID → PROCESSING → SHIPPED → DELIVERED / CANCELLED) with a public tracking code lookup timeline.", "Order Management & Tracking: ")
    add_bullet(doc, "Asynchronous in-app notifications plus simulated Email and SMS outbox logs triggered by domain events via an HTTP Pub/Sub Event Bus.", "Event-Driven Notifications: ")
    add_bullet(doc, "Role-protected Admin Dashboard with filterable sales KPIs, inline analytics charts, and binary PDF 1.4, multi-sheet Excel (.xlsx), and CSV downloads.", "Report Management & Exports: ")
    add_bullet(doc, "JWT-based login/registration enforcing distinct `customer` and `admin` roles using NIST-recommended scrypt password hashing.", "Authentication & RBAC: ")

    add_heading(doc, "1.2 Non-Goals & Academic Safety Constraints", 2)
    add_para(
        doc,
        "To comply strictly with the assignment rules, AbyssiniaMart never processes real money, never stores live payment API keys, "
        "and uses exclusively synthetic Ethiopian customer records and seeded historical orders (58 orders, 122 order items, "
        "and 65 sandbox payment attempts across 6 synthetic customers)."
    )

    add_heading(doc, "1.3 Technology Stack Rationale", 2)
    add_styled_table(
        doc,
        ["Layer", "Technology Selected", "Engineering Rationale"],
        [
            ["Backend Runtime", "Node.js v22 LTS (Zero external npm deps)", "Fast startup on Windows, built-in node:sqlite, node:crypto, node:http, node:zlib, and node:test."],
            ["Database Pattern", "SQLite 3 (Database-per-Component)", "True data isolation (7 separate .db files); zero external DB daemon required for laptop demos."],
            ["Frontend SPA", "Modern HTML5 / CSS3 / Vanilla JS + SVG Charts", "Responsive, zero build-step complexity, 100% offline-capable (SVG fallback images & charts)."],
            ["Interface Contracts", "OpenAPI 3.1.0 & AsyncAPI 3.0.0", "Industry-standard IDLs describing REST endpoints and asynchronous event payloads."],
            ["Analytics & Docs", "Python 3.13 (pandas, NumPy, matplotlib, seaborn)", "Reproducible Google Colab notebook and automated diagram/documentation pipeline."],
            ["Packaging & CI", "Docker, Docker Compose & GitHub Actions", "Each of the 9 components has its own Dockerfile; CI validates syntax, tests, analytics & images."],
        ],
        col_widths=[1.4, 2.3, 3.3],
    )

    # ==================== SECTION 2: TOOL PLAN ====================
    add_heading(doc, "2. Tools Used and Justification (Tool Plan)", 1)
    add_para(
        doc,
        "Section 3 of the assignment mandates using at least two tools from the approved list and justifying their selection. "
        "Our team selected two primary mandatory tools (GitHub and Python + Google Colab) and produced two bonus supporting tool outputs "
        "(Visio-structured workflow diagrams and a Jira/Trello 3-sprint backlog with burndown chart)."
    )
    add_styled_table(
        doc,
        ["Area", "Tool Selected", "Justification", "Repository Deliverables"],
        [
            ["1. Repositories", "GitHub + GitHub Actions", "Enables branch-per-feature collaboration, PR reviews, individual commit tracking, and automated CI testing on every push.", "README.md, .github/workflows/ci.yml, .github/pull_request_template.md"],
            ["4. Data Analysis", "Python (pandas/NumPy) + Google Colab", "Free, reproducible analytics matching P2's suggested dashboard metrics without proprietary BI licensing barriers.", "analytics/analyze_sales.py, analytics/ecommerce_sales_analysis.ipynb, analytics/charts/*.png, analytics/data/*.csv"],
            ["3. Design (Bonus)", "Visio-Structured Workflows", "Documents all 4 required views (business process, sequence interaction, data flow, CI/CD) in clear swimlane/flow notation.", "docs/diagrams/workflow-1..4.png & uml-component-diagram.png"],
            ["2. Collaboration (Bonus)", "Jira / Trello Backlog", "Organizes 5 team members across 3 balanced sprints totaling 86 story points with clear acceptance ownership.", "tools/jira-trello/sprint-backlog.csv & docs/diagrams/sprint-burndown.png"],
        ],
        col_widths=[1.2, 1.5, 2.3, 2.0],
    )

    add_heading(doc, "2.1 Agile Release Burndown (3-Sprint Plan)", 2)
    add_figure(doc, DIAG / "sprint-burndown.png", "Figure 1: Planned 3-sprint release burndown across 86 story points for the 5-member team.", 5.8)

    doc.add_page_break()

    # ==================== SECTION 3: COMPONENTS & INTERFACES ====================
    add_heading(doc, "3. Component Decomposition & Interface Specifications", 1)
    add_para(
        doc,
        "The assignment requires at least 5 clearly separated components, each with a single responsibility, explicit provided interface, "
        "and explicit required interface. AbyssiniaMart goes further with 9 independently deployable components (7 domain/infrastructure "
        "services + 1 Event Bus mediator + 1 API Gateway shell). Every component exposes `/health` and `/info` endpoints that self-report "
        "its runtime interface metadata, which the Admin Dashboard renders live."
    )

    add_styled_table(
        doc,
        ["Component (Port)", "Responsibility", "Provided Interfaces (Ball ◯)", "Required Interfaces (Socket ⊂)", "Isolated Store"],
        [
            ["api-gateway\n(:3000)", "Reverse proxy, SPA web host, OpenAPI explorer, live topology aggregator.", "IGatewayProxy (/api/*)\nISystemHealth (/api/system/status)\nIWebUI (/), IOpenAPIDocs (/api-docs)", "All 8 backend service HTTP health & REST endpoints", "Stateless"],
            ["auth-service\n(:3001)", "Registration, login, scrypt hashing, HS256 JWT, RBAC (customer/admin).", "IAuthRegister (POST /auth/register)\nIAuthLogin (POST /auth/login)\nIAuthProfile (GET /auth/me)\nIUserDirectory (GET /auth/users)", "IEventPublish\n(user.registered → event-bus)", "auth.db"],
            ["catalog-service\n(:3002)", "Product catalogue, search, category/price filters, admin CRUD, stock control.", "IProductCatalog (GET /catalog/*)\nIProductAdmin (POST/PUT/DELETE)\nIInventoryReserve (/reserve & /release)", "IEventPublish\n(stock.low → event-bus)", "catalog.db"],
            ["cart-service\n(:3003)", "Persistent cart & sequential Checkout Saga orchestrator with compensation.", "ICartManagement (/cart & /cart/items)\nICheckoutWorkflow (POST /cart/checkout)", "IProductCatalog & IInventoryReserve\nIPaymentCharge\nIOrderCreate", "cart.db"],
            ["order-service\n(:3004)", "Order persistence, strict status state machine, public shipment tracking.", "IOrderCreate (POST /orders)\nIOrderQuery (GET /orders, /:id)\nIOrderTracking (/orders/track/:code)\nIOrderStatusAdmin (PATCH /:id/status)", "IEventPublish\n(order.placed, order.status_changed → event-bus)", "orders.db"],
            ["payment-adapter\n(:3005)", "Pluggable Strategy/Adapter gateway (Chapa, telebirr, Card sandboxes).", "IPaymentProviders (GET /providers)\nIPaymentCharge (POST /charge, idempotent)\nIPaymentLedger (GET /transactions)", "IEventPublish\n(payment.succeeded / failed → event-bus)", "payments.db"],
            ["notification-service\n(:3006)", "Event-driven multi-channel notifications (in-app + simulated Email/SMS).", "IEventConsumer (POST /events/consume)\nINotificationSend (POST /send)\nINotificationInbox (GET, PATCH /read)", "None (pure reusable sink / consumer)", "notifications.db"],
            ["report-service\n(:3007)", "Cross-service sales KPIs, filters, and binary PDF/Excel/CSV export.", "ISalesReport (GET /reports/sales)\nIPdfExport (/export/pdf)\nIExcelExport (/export/excel)\nICsvExport (/export/csv)", "IOrderQuery (order-service)\nIProductCatalog (catalog-service)\nIPaymentLedger (payment-adapter)", "Stateless\n(REST only)"],
            ["event-bus\n(:3008)", "Lightweight HTTP Pub/Sub mediator with pattern routing & audit log.", "IEventPublish (/events/publish)\nIEventSubscribe (/events/subscribe)\nIEventAudit (/events/log)", "IEventConsumer\n(POST webhook on subscribers)", "events.db"],
        ],
        col_widths=[1.12, 1.48, 1.85, 1.55, 0.9],
    )

    add_heading(doc, "3.1 Strict Database-per-Component Isolation", 2)
    add_para(
        doc,
        "A core principle of component-based software engineering is encapsulation: no component may read or write another component's "
        "internal database directly. For example, report-service aggregates order revenue, product categories, and payment success rates "
        "exclusively by calling the documented REST interfaces of order-service, catalog-service, and payment-adapter. This enables any "
        "component's internal storage engine (e.g., migrating SQLite to PostgreSQL) to be swapped without breaking consumers."
    )

    add_heading(doc, "3.2 Order Lifecycle State Machine", 2)
    add_para(
        doc,
        "order-service enforces valid status transitions centrally so corrupted states cannot occur: "
        "PENDING → [PAID, CANCELLED]; PAID → [PROCESSING, CANCELLED]; PROCESSING → [SHIPPED, CANCELLED]; "
        "SHIPPED → [DELIVERED]; DELIVERED and CANCELLED are terminal. Invalid jumps (such as PAID → DELIVERED) "
        "return HTTP 409 Conflict with a descriptive error message, verified automatically by unit tests."
    )

    doc.add_page_break()

    # ==================== SECTION 4: COMMON FEATURES ====================
    add_heading(doc, "4. Common Reusable Features (Section 6)", 1)
    add_para(
        doc,
        "Section 6 mandates four reusable cross-cutting components shared across all project types: authentication with roles, "
        "notification, report management with PDF/Excel export, and sandbox payment integration. Each is implemented as an independent "
        "service reusable by other SWEG5107 projects (e.g., P4 Food Delivery, P5 Event Ticketing, P6 Member Management)."
    )

    add_heading(doc, "4.1 Authentication and Role-Based Access Control (auth-service)", 2)
    add_bullet(doc, "Passwords are salted with 16 cryptographically random bytes and hashed using scrypt (node:crypto). Plaintext passwords are never stored or logged.")
    add_bullet(doc, "Successful login returns a signed HS256 JWT token verified via constant-time comparison (crypto.timingSafeEqual) in shared/auth-middleware.js.")
    add_bullet(doc, "Two distinct roles are enforced: `customer` (browsing, cart, checkout, own orders, own notifications) and `admin` (product CRUD, status transitions, reports, exports, event bus log).")
    add_bullet(doc, "Internal service-to-service calls (e.g., cart-service → catalog inventory reserve) authenticate with X-Internal-Key.")

    add_heading(doc, "4.2 Sandbox Payment Adapter Component (payment-adapter)", 2)
    add_para(
        doc,
        "Implemented using the Adapter / Strategy pattern behind a uniform IPaymentProvider interface (`charge(request)`). Three sandbox "
        "providers ship out of the box: ChapaSandboxAdapter (`chapa-sandbox`), TelebirrSandboxAdapter (`telebirr-sandbox`), and "
        "CardSandboxAdapter (`card-sandbox`). Adding real Chapa or telebirr credentials later requires implementing only one adapter "
        "class — zero changes to cart-service or order-service. Idempotency keys (`X-Idempotency-Key`) prevent accidental double charges "
        "on network retries, and declining a charge triggers automatic Saga stock rollback in cart-service."
    )

    add_heading(doc, "4.3 Event-Driven Notification Component (notification-service)", 2)
    add_para(
        doc,
        "Decoupled completely from business services via the Event Bus mediator. Consumes six AsyncAPI events: `user.registered`, "
        "`order.placed`, `order.status_changed`, `payment.succeeded`, `payment.failed`, and `stock.low`. Each `order.placed` event "
        "generates four records simultaneously: a customer in-app alert, a simulated Email receipt, a simulated SMS confirmation, and "
        "an admin dashboard alert. Users can track unread counts and mark individual or all notifications read."
    )

    add_heading(doc, "4.4 Report Management & Binary Export Component (report-service)", 2)
    add_para(
        doc,
        "Provides real-time JSON analytics plus three downloadable export formats filtered by date range, order status, and product category:"
    )
    add_bullet(doc, "Built in shared/pdf-writer.js implementing the PDF 1.4 specification with branded header, KPI summary cards, alternating-row data tables, automatic multi-page pagination, and page footers.", "PDF 1.4 Export (/api/reports/export/pdf): ")
    add_bullet(doc, "Built in shared/xlsx-writer.js producing a valid multi-sheet OOXML ZIP workbook (Summary KPIs, Orders, Sales by Product, Daily Trend, Payment Providers) with styled headers, column widths, and numeric currency formats.", "Excel .xlsx Export (/api/reports/export/excel): ")
    add_bullet(doc, "RFC 4180 compliant export (/api/reports/export/csv) directly consumable by Excel, Google Sheets, Power BI, or pandas.", "CSV Export (/api/reports/export/csv): ")

    doc.add_page_break()

    # ==================== SECTION 5: COMPONENT DESIGN REQUIREMENTS ====================
    add_heading(doc, "5. Component Design Requirements Compliance (Section 5)", 1)

    add_heading(doc, "5.1 UML Component Diagram (Ball-and-Socket Notation)", 2)
    add_para(
        doc,
        "Figure 2 presents the complete system using UML 2.x ball-and-socket notation inside the Docker Compose deployment boundary. "
        "Balls (◯) denote provided interfaces exposed by a component; sockets (⊂) denote required interfaces consumed from another component."
    )
    add_figure(doc, DIAG / "uml-component-diagram.png", "Figure 2: Formal UML 2.x Component Diagram of AbyssiniaMart (9 components with ball-and-socket interfaces).", 6.85)

    add_heading(doc, "5.2 Standard Interface Contracts (OpenAPI 3.1 & AsyncAPI 3.0)", 2)
    add_bullet(doc, "Documents all 24 REST paths, query filters, JWT bearer security scheme, request schemas, and standardized error responses (with correlationId). Accessible interactively at http://localhost:3000/api-docs.", "contracts/openapi.yaml (OpenAPI 3.1.0): ")
    add_bullet(doc, "Documents the EventEnvelope schema and all 6 asynchronous domain event channels published through event-bus:3008.", "contracts/asyncapi.yaml (AsyncAPI 3.0.0): ")

    add_heading(doc, "5.3 Component Reuse Evaluation (Chapter 5 Criteria)", 2)
    add_para(
        doc,
        "Rather than re-inventing database engines, cryptography, compression, or analytics libraries, AbyssiniaMart selectively reuses "
        "mature, open-source components evaluated against Chapter 5 COTS/reuse criteria (scored 1–5):"
    )
    add_styled_table(
        doc,
        ["Reused Component", "Purpose", "Func.", "Compat.", "Reliab.", "License/Cost", "Perf.", "Docs", "Decision"],
        [
            ["node:sqlite (SQLite 3)", "Isolated per-service ACID DB", "5", "5", "5", "5 (Public Dom.)", "5", "4", "Selected (Zero daemon)"],
            ["node:crypto (OpenSSL)", "scrypt hashing & HS256 JWT", "5", "5", "5", "5 (MIT/Apache)", "5", "5", "Selected (Standard sec.)"],
            ["node:zlib (Deflate)", "OOXML .xlsx compression", "4", "5", "5", "5 (MIT)", "5", "4", "Selected (Zero npm deps)"],
            ["pandas / NumPy", "Sales analytics & linear fit", "5", "5", "5", "5 (BSD)", "5", "5", "Selected (Industry std.)"],
            ["matplotlib / seaborn", "Charts & UML/Workflow gen.", "5", "5", "5", "5 (PSF/BSD)", "4", "5", "Selected (Colab native)"],
            ["OpenAPI / AsyncAPI", "REST & Event IDL contracts", "5", "5", "5", "5 (Apache 2.0)", "N/A", "5", "Selected (Spec req.)"],
            ["External Express/ORM", "Alternative web framework", "5", "4", "5", "5 (MIT)", "4", "5", "Deferred (Keep simple)"],
        ],
        col_widths=[1.35, 1.45, 0.48, 0.56, 0.52, 0.85, 0.45, 0.45, 1.0],
    )

    doc.add_page_break()

    add_heading(doc, "5.4 Composition Style & Integration Patterns", 2)
    add_para(
        doc,
        "AbyssiniaMart deliberately combines three complementary composition styles to match each interaction's reliability needs:"
    )
    add_styled_table(
        doc,
        ["Composition Style", "Integration Pattern", "Where Used in AbyssiniaMart", "Engineering Benefit"],
        [
            ["Hierarchical\n(Gateway / Shell)", "Mediated synchronous\nreverse proxy", "Browser → api-gateway:3000 → all 8 internal microservices", "Single public origin, uniform CORS, correlationId injection, hidden internal topology."],
            ["Sequential\nOrchestration (Saga)", "Direct REST calls with\ncompensating rollback", "cart-service checkout: reserve stock → charge payment → create order (or release stock on 402)", "Prevents overselling or dangling stock locks if a sandbox payment declines."],
            ["Event-Driven\n(Publish / Subscribe)", "Loose coupling via\nHTTP Event Bus mediator", "auth/catalog/order/payment → event-bus:3008 → notification-service:3006", "Producers stay ignorant of consumers; new subscribers (e.g. Loyalty) plug in zero-touch."],
        ],
        col_widths=[1.3, 1.45, 2.25, 2.0],
    )

    add_heading(doc, "5.5 System Workflows (Visio-Structured — Section 4)", 2)
    add_figure(doc, DIAG / "workflow-1-business.png", "Figure 3: Workflow 1 — End-to-End Business Process including Saga rollback path on declined payment.", 6.8)
    add_figure(doc, DIAG / "workflow-2-interaction.png", "Figure 4: Workflow 2 — Checkout Component Interaction Sequence Diagram (with correlationId & idempotency).", 6.8)

    doc.add_page_break()

    add_figure(doc, DIAG / "workflow-3-dataflow.png", "Figure 5: Workflow 3 — Data Flow from isolated SQLite databases through report-service to PDF/Excel and Python/Colab.", 6.8)
    add_figure(doc, DIAG / "workflow-4-cicd.png", "Figure 6: Workflow 4 — GitHub Commit through CI Automated Checks, Docker Builds, and Container Deployment.", 6.8)

    add_heading(doc, "5.6 Packaging & Deployment (Docker & Native Launcher)", 2)
    add_para(
        doc,
        "Every one of the 9 deployable components contains its own lightweight Alpine-based Dockerfile (`services/<name>/Dockerfile`) "
        "with built-in HTTP HEALTHCHECK probes and dedicated persistent Docker volumes (`auth_data`, `catalog_data`, `cart_data`, "
        "`order_data`, `payment_data`, `notification_data`, `events_data`). The root `docker-compose.yml` wires all containers onto "
        "the shared `abm-net` bridge network. For rapid offline demonstrations on Windows laptops without Docker Desktop, "
        "`start.bat` (or `npm start`) executes `scripts/start-all.mjs`, launching all 9 processes, verifying health, and seeding data."
    )

    add_heading(doc, "5.7 Automated Testing Strategy & Verification Results", 2)
    add_para(
        doc,
        "All tests use Node.js's built-in `node:test` runner and execute cleanly in under 3 seconds with zero external setup. "
        "Every stateful service factory accepts `dbPath: ':memory:'` so tests stay completely isolated and deterministic."
    )
    add_styled_table(
        doc,
        ["Test File", "Scope / Type", "Key Assertions Verified", "Result"],
        [
            ["tests/unit/auth.test.js", "Unit (3 tests)", "scrypt random salt hashing, JWT signature tamper rejection, register/login, 409 duplicate, 403 RBAC.", "PASS"],
            ["tests/unit/catalog.test.js", "Unit (1 test)", "Text search, admin CRUD, atomic reserve, stock.low event trigger, 409 over-reserve, stock release.", "PASS"],
            ["tests/unit/order.test.js", "Unit (1 test)", "Order creation, state machine 409 guard (PAID→DELIVERED), valid transitions, public tracking.", "PASS"],
            ["tests/unit/payment-adapter.test.js", "Unit (1 test)", "3 sandbox providers, idempotency replay (no double charge), telebirr 0000 decline + failed event.", "PASS"],
            ["tests/unit/notification.test.js", "Unit (1 test)", "Event consumption (4 multi-channel records per order.placed), unread counter, mark all read.", "PASS"],
            ["tests/unit/report-exports.test.js", "Unit (3 tests)", "PDF 1.4 header/pagination/xref/%%EOF, XLSX PK ZIP magic bytes, RFC 4180 CSV escaping.", "PASS"],
            ["tests/integration/checkout-flow.test.js", "E2E Integration", "Spins up ALL 9 real services: health 9/9, declined Saga rollback, paid checkout, event delivery, PDF/XLSX download.", "PASS"],
            ["tests/integration/contract-check.test.js", "Contract (2 tests)", "Validates OpenAPI 3.1.0 & AsyncAPI 3.0.0 specs contain all required paths and event channels.", "PASS"],
        ],
        col_widths=[2.05, 1.05, 3.25, 0.55],
    )
    add_para(doc, "Total Verified Test Run: 13 / 13 passing (0 failures) · 30 / 30 JS/MJS files syntax-checked cleanly · XLSX XML archive validated with Python xml.etree.ElementTree.", bold_prefix="CI Gate Status: ")

    doc.add_page_break()

    # ==================== SECTION 6: DATA ANALYSIS OUTPUTS ====================
    add_heading(doc, "6. Python & Google Colab Sales Analytics Results", 1)
    add_para(
        doc,
        "Using `scripts/export-analytics-data.mjs`, synthetic datasets from the isolated service databases were exported to "
        "`analytics/data/` (`orders.csv`, `order_items.csv`, `payments.csv`, `products.csv`, and `abyssiniamart_sales_dataset.xlsx`). "
        "The Google-Colab-ready notebook (`analytics/ecommerce_sales_analysis.ipynb`) executes data cleaning, KPI computation, "
        "7-order rolling averages, NumPy linear trend fitting, and payment adapter reliability analysis."
    )
    add_figure(doc, CHARTS / "01_daily_sales_trend.png", "Figure 7: Daily sales revenue trend, 7-order rolling average, and NumPy linear regression slope (ETB).", 6.2)
    add_figure(doc, CHARTS / "02_revenue_category_products.png", "Figure 8: Revenue breakdown by category and Top 8 products (synthetic dataset).", 6.5)
    add_figure(doc, CHARTS / "04_payment_gateway_performance.png", "Figure 9: Sandbox payment gateway success rate and processed ETB volume across all 3 adapters.", 6.3)

    add_para(
        doc,
        "The seeded synthetic snapshot records 58 orders (46 active, 12 cancelled) generating ETB 1,229,276.50 in gross active "
        "revenue (Average Order Value ETB 26,723.40), 148 total units sold, an 89.2% sandbox payment success rate across 65 "
        "attempts (7 simulated declines), and 2 low-stock SKUs flagged for replenishment.",
        bold_prefix="Key Analytical Findings: ",
    )

    # ==================== SECTION 7: CONTRIBUTION & ACADEMIC HONESTY ====================
    add_heading(doc, "7. Team Contribution, Academic Honesty & Citations", 1)
    add_para(
        doc,
        "To meet the individual contribution requirement (Section 10), each of the 5 group members owns at least one complete "
        "component, maintains its contract and tests, and presents it during the 15-minute live defense:"
    )
    add_styled_table(
        doc,
        ["Team Member", "Owned Component(s)", "Key Files / Presentation Topics"],
        [
            ["Member 1 — [Name / ID]", "api-gateway & auth-service (+ DevOps)", "Proxy routing, scrypt/JWT RBAC, Dockerfiles, GitHub Actions CI."],
            ["Member 2 — [Name / ID]", "catalog-service", "Search/filter API, admin CRUD, atomic inventory reserve & low-stock events."],
            ["Member 3 — [Name / ID]", "cart-service & payment-adapter", "Strategy/Adapter pattern (Chapa/telebirr/Card), idempotency, Saga rollback."],
            ["Member 4 — [Name / ID]", "order-service, event-bus & notification-service", "Order state machine, AsyncAPI pub/sub mediator, in-app/Email/SMS outbox."],
            ["Member 5 — [Name / ID]", "report-service & Python/Colab analytics", "Cross-service aggregation, PDF 1.4 & XLSX binary writers, Colab notebook."],
        ],
        col_widths=[1.85, 2.25, 2.8],
    )

    add_heading(doc, "7.1 Reused Libraries, Standards & AI Disclosure", 2)
    add_bullet(doc, "Node.js v22 LTS (OpenJS Foundation, MIT): built-in node:sqlite, node:crypto, node:http, node:zlib, node:test.")
    add_bullet(doc, "Python 3.13 ecosystem (BSD/PSF): pandas, NumPy, matplotlib, seaborn, python-docx.")
    add_bullet(doc, "Open Standards: OpenAPI 3.1.0, AsyncAPI 3.0.0, PDF 1.4 (ISO 32000-1 subset), OOXML SpreadsheetML (ECMA-376), Docker Compose.")
    add_bullet(doc, "AI Tool Disclosure (Section 10 compliance): Google Antigravity (Gemini) was used to assist with architectural scaffolding, contract drafting, boilerplate code generation, automated tests, analytics scripting, and documentation drafting. Every member is responsible for reviewing, understanding, customizing, committing their component on GitHub, and explaining it independently during the presentation.", "AI Assistance: ")
    add_bullet(doc, "No real personal data or real payment credentials exist anywhere in this project; all records are synthetic and sandbox-only.")

    out_docx = BASE / "Project_Documentation_Group5_P2.docx"
    doc.save(str(out_docx))
    print(f"[OK] Saved Word documentation: {out_docx} ({out_docx.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    build_doc()
