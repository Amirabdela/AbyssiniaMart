"""
Generates high-resolution technical diagrams for SWEG5107 Group 5 (P2):
  1. uml-component-diagram.png  (Formal UML 2.x ball-and-socket notation!)
  2. workflow-1-business.png    (Visio Workflow 1: End-to-End Business Process)
  3. workflow-2-interaction.png (Visio Workflow 2: Checkout Sequence Interaction)
  4. workflow-3-dataflow.png    (Visio Workflow 3: Data Flow to Reports & Colab)
  5. workflow-4-cicd.png        (Visio Workflow 4: GitHub -> CI -> Docker Deployment)
  6. sprint-burndown.png        (3-Sprint Agile Burndown Chart)
"""
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.patches import FancyBboxPatch, Circle, Arc, FancyArrowPatch

OUT = Path(__file__).resolve().parent / "diagrams"
OUT.mkdir(parents=True, exist_ok=True)


def draw_box(ax, x, y, w, h, title, subtitle="", fc="#ffffff", ec="#1e293b", lw=1.6, title_color="#0f172a", fontsize=9.2, stereotype=""):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.02,rounding_size=0.14",
        facecolor=fc, edgecolor=ec, linewidth=lw, zorder=3
    )
    ax.add_patch(patch)
    cy = y + h * 0.52
    if stereotype:
        ax.text(x + w / 2, y + h - 0.19, stereotype, ha="center", va="center", fontsize=6.8, color="#64748b", style="italic", zorder=4)
        cy = y + h * 0.45
    if subtitle:
        title_lines = title.count("\n") + 1
        sub_lines = subtitle.count("\n") + 1
        title_y = y + h * (0.72 if title_lines + sub_lines >= 4 else 0.65)
        sub_y = y + h * (0.31 if title_lines + sub_lines >= 4 else 0.34)
        ax.text(x + w / 2, title_y, title, ha="center", va="center", fontsize=fontsize, fontweight="bold", color=title_color, zorder=4)
        ax.text(x + w / 2, sub_y, subtitle, ha="center", va="center", fontsize=7.0, color="#475569", zorder=4)
    else:
        ax.text(x + w / 2, cy, title, ha="center", va="center", fontsize=fontsize, fontweight="bold", color=title_color, zorder=4)


def draw_component_icon(ax, x, y):
    # Classic UML component miniature glyph in upper-right corner
    rect = patches.Rectangle((x, y), 0.28, 0.24, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=5)
    t1 = patches.Rectangle((x - 0.08, y + 0.15), 0.14, 0.05, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=6)
    t2 = patches.Rectangle((x - 0.08, y + 0.04), 0.14, 0.05, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=6)
    ax.add_patch(rect); ax.add_patch(t1); ax.add_patch(t2)


def draw_ball_socket(ax, x1, y1, x2, y2, label="", color="#0f766e", horizontal=True):
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    ax.plot([x1, mx], [y1, my], color=color, linewidth=1.6, zorder=2)
    ax.plot([mx, x2], [y2, y2] if False else [my, y2], color=color, linewidth=1.6, zorder=2)
    # Ball (provided interface)
    ball = Circle((mx, my), 0.11, facecolor="#ffffff", edgecolor=color, linewidth=1.8, zorder=5)
    ax.add_patch(ball)
    # Socket (required interface semi-circle)
    theta1, theta2 = (-90, 90) if horizontal else (180, 360)
    if horizontal and x1 > x2:
        theta1, theta2 = (90, 270)
    if not horizontal and y1 > y2:
        theta1, theta2 = (0, 180)
    sock = Arc((mx, my), 0.34, 0.34, angle=0, theta1=theta1, theta2=theta2, color=color, linewidth=1.8, zorder=4)
    ax.add_patch(sock)
    if label:
        off_y = 0.25 if horizontal else 0.0
        off_x = 0.0 if horizontal else 0.26
        ha = "center" if horizontal else "left"
        ax.text(mx + off_x, my + off_y, label, ha=ha, va="center", fontsize=6.5, fontweight="bold", color=color,
                bbox=dict(boxstyle="round,pad=0.12", fc="#ffffff", ec="none", alpha=0.88), zorder=6)


def draw_arrow(ax, x1, y1, x2, y2, label="", color="#334155", ls="-", lw=1.6):
    arr = FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>", mutation_scale=13, color=color, linestyle=ls, linewidth=lw, zorder=2)
    ax.add_patch(arr)
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        ax.text(mx, my + 0.17, label, ha="center", va="center", fontsize=7.0, color=color, fontweight="bold",
                bbox=dict(boxstyle="round,pad=0.12", fc="#f8fafc", ec="none", alpha=0.92), zorder=5)


def make_uml_component_diagram():
    fig, ax = plt.subplots(figsize=(14, 8.6))
    ax.set_xlim(0, 14); ax.set_ylim(0, 8.8); ax.axis("off")
    fig.patch.set_facecolor("#f8fafc")

    # Outer system boundary
    boundary = FancyBboxPatch((0.25, 0.3), 13.5, 7.65, boxstyle="round,pad=0.05,rounding_size=0.18",
                              facecolor="#ffffff", edgecolor="#64748b", linewidth=1.5, linestyle="--", zorder=1)
    ax.add_patch(boundary)
    ax.text(7, 8.38, "UML 2.x Component Diagram — AbyssiniaMart E-Commerce Platform (Group 5 · P2)",
            ha="center", fontsize=14, fontweight="bold", color="#0f172a")
    ax.text(7, 8.07, "Ball (◯) = Provided Interface   ·   Socket (⊂) = Required Interface   ·   Database-per-Component Isolation   ·   Docker Compose Network",
            ha="center", fontsize=8.5, color="#475569")

    # Top: Browser & API Gateway
    draw_box(ax, 0.7, 6.2, 2.3, 1.15, "Web Browser SPA", "Customer / Admin UI\n(HTML/CSS/JS)", fc="#eff6ff", ec="#2563eb", stereotype="<<client>>")
    draw_box(ax, 4.7, 6.15, 3.6, 1.25, "api-gateway :3000", "Reverse Proxy · /api/*\nOpenAPI Explorer · Health", fc="#ecfdf5", ec="#0f766e", stereotype="<<component>>")
    draw_component_icon(ax, 7.92, 7.05)

    draw_box(ax, 10.1, 6.15, 3.1, 1.25, "auth-service :3001", "scrypt · HS256 JWT\nRBAC: customer | admin\n[auth.db]", fc="#fef3c7", ec="#d97706", stereotype="<<component>>")
    draw_component_icon(ax, 12.82, 7.05)

    # Middle row: Core Business Components
    draw_box(ax, 0.7, 3.55, 2.9, 1.4, "catalog-service :3002", "Products, Search, Filters\nAtomic Stock Reserve\n[catalog.db]", fc="#f0f9ff", ec="#0284c7", stereotype="<<component>>")
    draw_component_icon(ax, 3.22, 4.6)

    draw_box(ax, 4.9, 3.55, 3.1, 1.4, "cart-service :3003", "Cart & Checkout Saga\nCompensating Rollback\n[cart.db]", fc="#eef2ff", ec="#4f46e5", stereotype="<<component>>")
    draw_component_icon(ax, 7.62, 4.6)

    draw_box(ax, 9.6, 3.55, 3.5, 1.4, "order-service :3004", "Order State Machine\nPublic Tracking Timeline\n[orders.db]", fc="#faf5ff", ec="#7c3aed", stereotype="<<component>>")
    draw_component_icon(ax, 12.72, 4.6)

    # Bottom row: Payment Adapter, Event Bus, Notification, Report
    draw_box(ax, 0.7, 0.9, 3.0, 1.45, "payment-adapter :3005", "Strategy/Adapter Pattern\nChapa | telebirr | Card\n[payments.db] (Sandbox)", fc="#fff7ed", ec="#ea580c", stereotype="<<reused adapter>>")
    draw_component_icon(ax, 3.32, 2.0)

    draw_box(ax, 4.7, 0.9, 2.5, 1.45, "event-bus :3008", "Async Pub/Sub Mediator\nEvent Audit Log\n[events.db]", fc="#f1f5f9", ec="#334155", stereotype="<<mediator>>")
    draw_component_icon(ax, 6.82, 2.0)

    draw_box(ax, 8.0, 0.9, 2.65, 1.45, "notification-service :3006", "In-App + Email/SMS\nOutbox Consumer\n[notifications.db]", fc="#fef2f2", ec="#dc2626", stereotype="<<component>>")
    draw_component_icon(ax, 10.27, 2.0)

    draw_box(ax, 11.2, 0.9, 2.25, 1.45, "report-service :3007", "KPI Aggregator\nPDF · Excel · CSV\n(Stateless REST)", fc="#ecfdf5", ec="#059669", stereotype="<<component>>")
    draw_component_icon(ax, 13.07, 2.0)

    # Ball-and-socket interface connectors
    draw_ball_socket(ax, 3.0, 6.77, 4.7, 6.77, "HTTP/REST", "#2563eb", horizontal=True)
    draw_ball_socket(ax, 8.3, 6.77, 10.1, 6.77, "IAuth", "#d97706", horizontal=True)

    # Gateway -> core services
    draw_arrow(ax, 5.4, 6.15, 2.4, 4.95, "/api/catalog", "#0284c7")
    draw_arrow(ax, 6.5, 6.15, 6.5, 4.95, "/api/cart", "#4f46e5")
    draw_arrow(ax, 7.6, 6.15, 10.9, 4.95, "/api/orders", "#7c3aed")

    # Cart Orchestration (ball-and-socket!)
    draw_ball_socket(ax, 4.9, 4.25, 3.6, 4.25, "IInventory", "#0284c7", horizontal=True)
    draw_ball_socket(ax, 8.0, 4.25, 9.6, 4.25, "IOrderCreate", "#7c3aed", horizontal=True)
    # Clean diagonal payment socket on left side of cart -> top of payment-adapter (no crossing!)
    draw_ball_socket(ax, 5.15, 3.55, 1.9, 2.35, "IPaymentCharge", "#ea580c", horizontal=False)

    # Event-Driven Pub/Sub (AsyncAPI) — routed cleanly without crossing ball-and-sockets
    draw_arrow(ax, 10.8, 3.55, 6.6, 2.35, "order.*", "#334155", ls="--")
    draw_arrow(ax, 3.7, 1.85, 4.7, 1.85, "payment.*", "#ea580c", ls="--")
    # Route stock.low straight down from right side of catalog into left-top of event-bus
    draw_arrow(ax, 3.25, 3.55, 5.65, 2.35, "stock.low", "#0284c7", ls="--")
    draw_ball_socket(ax, 7.2, 1.62, 8.0, 1.62, "IEvent", "#dc2626", horizontal=True)

    # Report Service REST aggregation
    draw_arrow(ax, 12.3, 2.35, 12.1, 3.55, "IOrderQuery", "#059669", ls=":")

    # Legend bar
    ax.text(0.55, 0.48, "Composition Style: Hybrid — Hierarchical (API Gateway), Sequential Saga (Cart Checkout), & Event-Driven Pub/Sub (Event Bus → Notification).",
            fontsize=7.6, color="#334155", fontweight="bold")

    fig.tight_layout()
    fig.savefig(OUT / "uml-component-diagram.png", dpi=170, facecolor=fig.get_facecolor())
    plt.close(fig)


def make_workflow_1_business():
    fig, ax = plt.subplots(figsize=(13, 3.8))
    ax.set_xlim(0, 13); ax.set_ylim(0, 4.0); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.5, 3.6, "Workflow 1 — End-to-End Business Process (Customer & Admin Lifecycle)", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    steps = [
        ("1. Register\n& Sign In", "auth-service\n(JWT + Role)", "#eff6ff", "#2563eb"),
        ("2. Search &\nBrowse", "catalog-service\n(Filters, SKU)", "#f0f9ff", "#0284c7"),
        ("3. Add to\nCart", "cart-service\n(VAT, Delivery)", "#eef2ff", "#4f46e5"),
        ("4. Sandbox\nCheckout", "payment-adapter\n(Chapa/telebirr)", "#fff7ed", "#ea580c"),
        ("5. Create\nOrder", "order-service\n(State: PAID)", "#faf5ff", "#7c3aed"),
        ("6. Notify\nCustomer", "event-bus ->\nIn-App/Email/SMS", "#fef2f2", "#dc2626"),
        ("7. Track &\nDeliver", "Admin Updates\nPublic Timeline", "#ecfdf5", "#059669"),
    ]
    w, h, gap = 1.5, 1.45, 0.25
    sx = 0.48
    for i, (t, s, fc, ec) in enumerate(steps):
        x = sx + i * (w + gap)
        draw_box(ax, x, 1.45, w, h, t, s, fc=fc, ec=ec, fontsize=8.6)
        if i < len(steps) - 1:
            draw_arrow(ax, x + w, 2.18, x + w + gap, 2.18, "", "#334155")

    # Compensation branch
    draw_box(ax, 5.2, 0.3, 3.1, 0.65, "Payment Declined -> Saga Rollback", "Release reserved stock & notify user", fc="#fee2e2", ec="#dc2626", fontsize=7.6)
    draw_arrow(ax, 6.45, 1.45, 6.45, 0.95, "HTTP 402", "#dc2626", ls="--")
    draw_arrow(ax, 5.2, 0.62, 2.95, 1.45, "release stock", "#dc2626", ls="--")

    fig.tight_layout()
    fig.savefig(OUT / "workflow-1-business.png", dpi=160)
    plt.close(fig)


def make_workflow_2_interaction():
    fig, ax = plt.subplots(figsize=(13, 6.6))
    ax.set_xlim(0, 13); ax.set_ylim(0, 6.8); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.5, 6.45, "Workflow 2 — Component Interaction Sequence Diagram (Checkout Use Case)", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    actors = [
        (0.95, "Customer\nBrowser"),
        (2.80, "api-gateway\n:3000"),
        (4.65, "cart-service\n:3003"),
        (6.50, "catalog-service\n:3002"),
        (8.35, "payment-adapter\n:3005"),
        (10.20, "order-service\n:3004"),
        (12.05, "event-bus &\nnotifications"),
    ]
    for x, label in actors:
        draw_box(ax, x - 0.72, 5.45, 1.44, 0.68, label, fc="#f1f5f9", ec="#1e293b", fontsize=7.5)
        ax.plot([x, x], [0.55, 5.45], linestyle=":", color="#94a3b8", linewidth=1.3, zorder=1)

    msgs = [
        (0.95, 2.80, 5.05, "1. POST /api/cart/checkout (JWT)", "#2563eb", "-"),
        (2.80, 4.65, 4.65, "2. Forward w/ correlationId", "#0f766e", "-"),
        (4.65, 6.50, 4.22, "3. POST /catalog/inventory/reserve", "#0284c7", "-"),
        (6.50, 4.65, 3.85, "4. 200 OK (stock decremented)", "#0284c7", "--"),
        (4.65, 8.35, 3.42, "5. POST /payments/charge (Idempotency-Key)", "#ea580c", "-"),
        (8.35, 12.05, 3.02, "6. Publish payment.succeeded (Async)", "#ea580c", "--"),
        (8.35, 4.65, 2.65, "7. 201 SUCCEEDED (tx ref)", "#ea580c", "--"),
        (4.65, 10.20, 2.22, "8. POST /orders (status=PAID)", "#7c3aed", "-"),
        (10.20, 12.05, 1.82, "9. Publish order.placed (Async)", "#7c3aed", "--"),
        (10.20, 4.65, 1.45, "10. 201 Order + TrackingCode", "#7c3aed", "--"),
        (4.65, 0.95, 0.98, "11. 201 Confirmation (Clear Cart)", "#059669", "--"),
    ]
    for x1, x2, y, text, color, ls in msgs:
        draw_arrow(ax, x1, y, x2, y, text, color=color, ls=ls, lw=1.6)

    fig.tight_layout()
    fig.savefig(OUT / "workflow-2-interaction.png", dpi=160)
    plt.close(fig)


def make_workflow_3_dataflow():
    fig, ax = plt.subplots(figsize=(13, 4.6))
    ax.set_xlim(0, 13); ax.set_ylim(0, 4.8); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.5, 4.4, "Workflow 3 — Data Flow Architecture (Isolated Databases → Reports → Python / Colab)", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    sources = [
        ("auth.db\n(users, roles)", 3.15, "#fef3c7", "#d97706"),
        ("catalog.db\n(products, stock)", 2.2, "#f0f9ff", "#0284c7"),
        ("orders.db\n(orders, history)", 1.25, "#faf5ff", "#7c3aed"),
        ("payments.db\n(transactions)", 0.3, "#fff7ed", "#ea580c"),
    ]
    for title, y, fc, ec in sources:
        draw_box(ax, 0.45, y, 2.25, 0.72, title, fc=fc, ec=ec, fontsize=8.0)

    draw_box(ax, 3.6, 1.35, 2.5, 1.7, "report-service\n(REST Aggregator)", "Cross-service KPIs\nDate/Status/Category\nFilters (No shared DB)", fc="#ecfdf5", ec="#059669", fontsize=8.8)
    draw_box(ax, 7.05, 2.65, 2.3, 0.95, "PDF 1.4 & Excel\n(.xlsx) Exports", "Admin Download\n(shared/pdf & xlsx)", fc="#eff6ff", ec="#2563eb", fontsize=8.4)
    draw_box(ax, 7.05, 1.25, 2.3, 0.95, "CSV / XLSX\nAnalytics Dataset", "analytics/data/*.csv\nexport-analytics-data.mjs", fc="#f1f5f9", ec="#334155", fontsize=8.4)
    draw_box(ax, 10.2, 1.25, 2.35, 2.35, "Python / Google\nColab Notebook", "pandas + NumPy\nmatplotlib / seaborn\n4 Visuals & Trend\nLow-Stock Insights", fc="#fffbeb", ec="#b45309", fontsize=8.8)

    for _, y, _, ec in sources:
        draw_arrow(ax, 2.7, y + 0.36, 3.6, 2.2, "", color=ec)
    draw_arrow(ax, 6.1, 2.55, 7.05, 3.1, "binary", "#2563eb")
    draw_arrow(ax, 6.1, 1.85, 7.05, 1.72, "export", "#334155")
    draw_arrow(ax, 9.35, 1.72, 10.2, 2.2, "pandas", "#b45309")

    fig.tight_layout()
    fig.savefig(OUT / "workflow-3-dataflow.png", dpi=160)
    plt.close(fig)


def make_workflow_4_cicd():
    fig, ax = plt.subplots(figsize=(13, 3.6))
    ax.set_xlim(0, 13); ax.set_ylim(0, 3.8); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.5, 3.38, "Workflow 4 — Deployment & GitHub Actions CI/CD Pipeline", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    stages = [
        ("1. Feature Branch\n& Pull Request", "GitHub Repo\nCode Review", "#f1f5f9", "#334155"),
        ("2. Syntax Check\n(Node 22)", "npm run check\n30 JS/MJS Files", "#eff6ff", "#2563eb"),
        ("3. Unit & E2E\nContract Tests", "node --test\n13/13 Automated", "#eef2ff", "#4f46e5"),
        ("4. Python & YAML\nValidation", "OpenAPI + AsyncAPI\nanalyze_sales.py", "#fffbeb", "#d97706"),
        ("5. Docker Build\n(9 Images)", "docker compose\nbuild & config", "#f0f9ff", "#0284c7"),
        ("6. Deployed\nEnvironment", "docker compose up\nPorts 3000–3008", "#ecfdf5", "#059669"),
    ]
    w, h, gap = 1.82, 1.45, 0.24
    sx = 0.42
    for i, (t, s, fc, ec) in enumerate(stages):
        x = sx + i * (w + gap)
        draw_box(ax, x, 1.25, w, h, t, s, fc=fc, ec=ec, fontsize=8.4)
        if i < len(stages) - 1:
            draw_arrow(ax, x + w, 1.98, x + w + gap, 1.98, "", "#334155")

    ax.text(6.5, 0.62, "Trigger: Push / Pull Request to main, develop, or feat/**  ·  Config: .github/workflows/ci.yml  ·  100% Automated Quality Gate",
            ha="center", fontsize=8.2, color="#475569", style="italic")

    fig.tight_layout()
    fig.savefig(OUT / "workflow-4-cicd.png", dpi=160)
    plt.close(fig)


def make_sprint_burndown():
    days = np.arange(0, 16)
    ideal = np.linspace(86, 0, len(days))
    actual = np.array([86, 86, 81, 76, 71, 68, 60, 52, 47, 40, 34, 26, 18, 10, 5, 0])

    fig, ax = plt.subplots(figsize=(8.8, 4.2))
    ax.plot(days, ideal, "--", color="#94a3b8", linewidth=2, label="Ideal Burndown (86 Story Points)")
    ax.plot(days, actual, "-o", color="#0f766e", linewidth=2.5, markersize=5, label="Actual Remaining Work")
    ax.fill_between(days, actual, alpha=0.12, color="#0f766e")
    ax.axvline(5, color="#cbd5e1", linestyle=":", linewidth=1.2)
    ax.axvline(10, color="#cbd5e1", linestyle=":", linewidth=1.2)
    ax.text(2.5, 88, "Sprint 1 (Core & Auth)", ha="center", fontsize=8.2, color="#475569", fontweight="bold")
    ax.text(7.5, 88, "Sprint 2 (Checkout & Events)", ha="center", fontsize=8.2, color="#475569", fontweight="bold")
    ax.text(12.5, 88, "Sprint 3 (Reports, CI & Docs)", ha="center", fontsize=8.2, color="#475569", fontweight="bold")
    ax.set_title("3-Sprint Agile Release Burndown Chart (Planned Backlog — 86 pts)", fontsize=12, fontweight="bold", pad=16)
    ax.set_xlabel("Project Working Day")
    ax.set_ylabel("Remaining Story Points")
    ax.set_ylim(-2, 95)
    ax.legend(loc="lower left")
    fig.tight_layout()
    fig.savefig(OUT / "sprint-burndown.png", dpi=150)
    plt.close(fig)


if __name__ == "__main__":
    make_uml_component_diagram()
    make_workflow_1_business()
    make_workflow_2_interaction()
    make_workflow_3_dataflow()
    make_workflow_4_cicd()
    make_sprint_burndown()
    print(f"[OK] Generated 6 high-resolution technical diagrams in {OUT}")
