"""
Generates high-resolution, implementation-accurate technical diagrams for SWEG5107 Group 5 (P2):
  1. uml-component-diagram.png  (UML 2.x ball-and-socket notation — all 9 components & links)
  2. workflow-1-business.png    (End-to-End Business Process w/ accurate Saga rollback to Cart)
  3. workflow-2-interaction.png (Checkout Sequence Diagram — separated lifelines + alt rollback)
  4. workflow-3-dataflow.png    (Data Flow — REST APIs -> report-service + offline batch export)
  5. workflow-4-cicd.png        (CI/CD Pipeline — matches actual ci.yml & repo counts)
  6. sprint-burndown.png        (Illustrative 3-Sprint Plan derived directly from sprint-backlog.csv)
"""
import csv
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.patches import FancyBboxPatch, Circle, Arc, FancyArrowPatch

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
OUT = BASE / "diagrams"
OUT.mkdir(parents=True, exist_ok=True)


def count_js_files():
    count = 0
    for p in ROOT.rglob("*"):
        if p.suffix in (".js", ".mjs") and not any(x in p.parts for x in ("node_modules", ".git", "data")):
            count += 1
    return count


def load_backlog_stats():
    csv_path = ROOT / "tools" / "jira-trello" / "sprint-backlog.csv"
    sprints = {"Sprint 1": 0, "Sprint 2": 0, "Sprint 3": 0}
    with open(csv_path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            sprints[row["Sprint"]] = sprints.get(row["Sprint"], 0) + int(row["Story Points"])
    total = sum(sprints.values())
    return total, sprints


def draw_box(ax, x, y, w, h, title, subtitle="", fc="#ffffff", ec="#1e293b", lw=1.6, title_color="#0f172a", fontsize=9.0, stereotype=""):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.02,rounding_size=0.14",
        facecolor=fc, edgecolor=ec, linewidth=lw, zorder=3
    )
    ax.add_patch(patch)
    cy = y + h * 0.50
    if stereotype:
        ax.text(x + w * 0.44, y + h - 0.17, stereotype, ha="center", va="center", fontsize=6.6, color="#64748b", style="italic", zorder=4)
        cy = y + h * 0.44
    if subtitle:
        total_lines = title.count("\n") + subtitle.count("\n") + 2
        title_y = y + h * (0.64 if total_lines >= 4 else 0.62)
        sub_y = y + h * (0.28 if total_lines >= 4 else 0.31)
        ax.text(x + w / 2, title_y, title, ha="center", va="center", fontsize=fontsize, fontweight="bold", color=title_color, zorder=4)
        ax.text(x + w / 2, sub_y, subtitle, ha="center", va="center", fontsize=6.9, color="#475569", zorder=4)
    else:
        ax.text(x + w / 2, cy, title, ha="center", va="center", fontsize=fontsize, fontweight="bold", color=title_color, zorder=4)


def draw_component_icon(ax, x, y):
    rect = patches.Rectangle((x, y), 0.25, 0.21, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=5)
    t1 = patches.Rectangle((x - 0.07, y + 0.13), 0.12, 0.045, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=6)
    t2 = patches.Rectangle((x - 0.07, y + 0.035), 0.12, 0.045, facecolor="#f8fafc", edgecolor="#334155", linewidth=0.9, zorder=6)
    ax.add_patch(rect); ax.add_patch(t1); ax.add_patch(t2)


def draw_ball_socket(ax, x1, y1, x2, y2, label="", color="#0f766e", orientation="h", label_offset=(0, 0.23)):
    """x1,y1 = consumer (socket side); x2,y2 = provider (ball side)."""
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    ax.plot([x1, mx], [y1, my], color=color, linewidth=1.6, zorder=2)
    ax.plot([mx, x2], [my, y2], color=color, linewidth=1.6, zorder=2)
    ball = Circle((mx, my), 0.10, facecolor="#ffffff", edgecolor=color, linewidth=1.8, zorder=5)
    ax.add_patch(ball)
    if orientation == "h":
        theta1, theta2 = (-90, 90) if x1 < x2 else (90, 270)
    else:
        theta1, theta2 = (180, 360) if y1 > y2 else (0, 180)
    sock = Arc((mx, my), 0.30, 0.30, angle=0, theta1=theta1, theta2=theta2, color=color, linewidth=1.8, zorder=4)
    ax.add_patch(sock)
    if label:
        ax.text(
            mx + label_offset[0], my + label_offset[1], label,
            ha="center", va="center", fontsize=6.4, fontweight="bold", color=color,
            bbox=dict(boxstyle="round,pad=0.12", fc="#ffffff", ec="none", alpha=0.93), zorder=6
        )


def draw_arrow(ax, x1, y1, x2, y2, label="", color="#334155", ls="-", lw=1.4, label_pos=0.5, label_dy=0.14, label_dx=0.0):
    arr = FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>", mutation_scale=12, color=color, linestyle=ls, linewidth=lw, zorder=2)
    ax.add_patch(arr)
    if label:
        mx = x1 + (x2 - x1) * label_pos + label_dx
        my = y1 + (y2 - y1) * label_pos + label_dy
        ax.text(
            mx, my, label, ha="center", va="center", fontsize=6.6, color=color, fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.11", fc="#ffffff", ec="none", alpha=0.93), zorder=6
        )


def make_uml_component_diagram():
    fig, ax = plt.subplots(figsize=(15.5, 9.4))
    ax.set_xlim(0, 15.5); ax.set_ylim(0, 9.4); ax.axis("off")
    fig.patch.set_facecolor("#f8fafc")

    boundary = FancyBboxPatch((0.25, 0.55), 15.0, 7.85, boxstyle="round,pad=0.05,rounding_size=0.18",
                              facecolor="#ffffff", edgecolor="#64748b", linewidth=1.4, linestyle="--", zorder=1)
    ax.add_patch(boundary)
    ax.text(7.75, 8.95, "UML 2.x Component Diagram — AbyssiniaMart E-Commerce Platform (Group 5 · P2)",
            ha="center", fontsize=14, fontweight="bold", color="#0f172a")
    ax.text(7.75, 8.62, "Ball (◯) = Provided Interface   ·   Socket (⊂) = Required Interface   ·   9 Independently Deployable Components   ·   7 Isolated SQLite DBs",
            ha="center", fontsize=8.4, color="#475569")

    # Row 1: Client + API Gateway + Auth
    draw_box(ax, 0.65, 6.65, 2.3, 1.25, "Web Browser SPA", "Customer / Admin UI\n(HTML/CSS/JS)", fc="#eff6ff", ec="#2563eb", stereotype="<<client>>")
    draw_box(ax, 4.95, 6.55, 4.1, 1.4, "api-gateway :3000", "Reverse Proxy · /api/*\nStrips X-Internal-Key · /api-docs\n(Stateless)", fc="#ecfdf5", ec="#0f766e", stereotype="<<component>>")
    draw_component_icon(ax, 8.68, 7.62)

    draw_box(ax, 11.45, 6.55, 3.3, 1.4, "auth-service :3001", "scrypt · HS256 JWT\nRBAC: customer | admin\n[auth.db]", fc="#fef3c7", ec="#d97706", stereotype="<<component>>")
    draw_component_icon(ax, 14.38, 7.62)

    # Row 2: Core Business Services
    draw_box(ax, 0.65, 3.85, 3.1, 1.45, "catalog-service :3002", "Products, Search, CRUD\nAtomic Reserve / Release\n[catalog.db]", fc="#f0f9ff", ec="#0284c7", stereotype="<<component>>")
    draw_component_icon(ax, 3.38, 4.97)

    draw_box(ax, 5.5, 3.85, 3.1, 1.45, "cart-service :3003", "Persistent Cart\nCheckout Saga Orchestrator\n[cart.db]", fc="#eef2ff", ec="#4f46e5", stereotype="<<component>>")
    draw_component_icon(ax, 8.23, 4.97)

    draw_box(ax, 10.65, 3.85, 3.4, 1.45, "order-service :3004", "Order State Machine\nCancel Compensation · Tracking\n[orders.db]", fc="#faf5ff", ec="#7c3aed", stereotype="<<component>>")
    draw_component_icon(ax, 13.68, 4.97)

    # Row 3: Adapters, Event Bus, Notifications, Reports
    draw_box(ax, 0.65, 1.05, 3.2, 1.45, "payment-adapter :3005", "Strategy/Adapter (Sandbox)\nChapa | telebirr | Card · Refund\n[payments.db]", fc="#fff7ed", ec="#ea580c", stereotype="<<reused adapter>>")
    draw_component_icon(ax, 3.48, 2.17)

    draw_box(ax, 4.75, 1.05, 2.75, 1.45, "event-bus :3008", "HTTP Pub/Sub Mediator\n1 Retry · Audit Log\n[events.db]", fc="#f1f5f9", ec="#334155", stereotype="<<mediator>>")
    draw_component_icon(ax, 7.13, 2.17)

    draw_box(ax, 8.25, 1.05, 3.05, 1.45, "notification-service :3006", "In-App + Email/SMS Outbox\nEvent Consumer Sink\n[notifications.db]", fc="#fef2f2", ec="#dc2626", stereotype="<<component>>")
    draw_component_icon(ax, 10.93, 2.17)

    draw_box(ax, 12.0, 1.05, 2.85, 1.45, "report-service :3007", "Filtered KPI Aggregator\nPDF 1.4 · XLSX · CSV\n(Stateless REST)", fc="#ecfdf5", ec="#059669", stereotype="<<component>>")
    draw_component_icon(ax, 14.48, 2.17)

    # Gateway ball-and-socket links
    draw_ball_socket(ax, 2.95, 7.25, 4.95, 7.25, "HTTP/REST", "#2563eb", "h", (0, 0.24))
    draw_ball_socket(ax, 9.05, 7.25, 11.45, 7.25, "IAuth", "#d97706", "h", (0, 0.24))

    # Gateway proxy routes (all 7 remaining backend services clearly labeled)
    draw_arrow(ax, 5.45, 6.55, 2.35, 5.30, "/api/catalog", "#0284c7", label_pos=0.45, label_dy=0.14)
    draw_arrow(ax, 6.50, 6.55, 6.80, 5.30, "/api/cart", "#4f46e5", label_pos=0.50, label_dy=0.0, label_dx=-0.52)
    draw_arrow(ax, 7.75, 6.55, 11.65, 5.30, "/api/orders", "#7c3aed", label_pos=0.48, label_dy=0.14)
    # Fan-out routes to Row 3 along clean margins
    ax.plot([5.1, 4.35, 4.35, 3.85], [6.55, 5.75, 2.82, 2.50], color="#0f766e", lw=1.1, ls=":", zorder=1)
    ax.text(4.42, 5.68, "/api/payments", fontsize=6.0, color="#0f766e", fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.08", fc="#ffffff", ec="none", alpha=0.9), zorder=5)
    ax.plot([7.15, 7.15, 9.75, 9.75], [6.55, 5.88, 5.88, 2.50], color="#0f766e", lw=1.0, ls=":", zorder=1)
    ax.text(9.85, 5.96, "/api/notifications  ·  /api/events/log  ·  /api/reports", fontsize=5.9, color="#0f766e", fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.08", fc="#ffffff", ec="none", alpha=0.94), zorder=6)
    ax.plot([9.75, 14.98, 14.98, 14.85], [5.88, 5.88, 1.78, 1.78], color="#0f766e", lw=1.0, ls=":", zorder=1)
    ax.plot([9.75, 6.12, 6.12], [5.88, 5.88, 2.50], color="#0f766e", lw=0.0) # visual spacer only

    # Cart Orchestration (ball-and-socket)
    draw_ball_socket(ax, 5.50, 4.58, 3.75, 4.58, "IInventoryReserve\n(/reserve & /release)", "#0284c7", "h", (0, 0.30))
    draw_ball_socket(ax, 8.60, 4.58, 10.65, 4.58, "IOrderCreate", "#7c3aed", "h", (0, 0.25))
    draw_ball_socket(ax, 5.75, 3.85, 2.75, 2.50, "IPaymentCharge &\nIPaymentRefund", "#ea580c", "v", (-0.98, -0.05))

    # Event-Driven Pub/Sub (AsyncAPI 3.0 — dashed lines routed cleanly)
    draw_arrow(ax, 1.95, 3.85, 5.15, 2.50, "stock.low", "#0284c7", ls="--", label_pos=0.22, label_dx=-0.52, label_dy=0.05)
    draw_arrow(ax, 3.85, 1.78, 4.75, 1.78, "payment.*", "#ea580c", ls="--", label_pos=0.5, label_dy=0.20)
    draw_arrow(ax, 11.15, 3.85, 6.95, 2.50, "order.*", "#334155", ls="--", label_pos=0.35, label_dy=0.14)
    # auth-service -> event-bus routed cleanly down right edge of auth-service inside corridor
    ax.annotate("", xy=(6.55, 2.50), xytext=(14.35, 6.55),
                arrowprops=dict(arrowstyle="-|>", color="#d97706", ls="--", lw=1.2, connectionstyle="angle,angleA=-90,angleB=0,rad=8"), zorder=1)
    ax.text(14.32, 3.25, "user.registered", fontsize=6.1, color="#d97706", fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.08", fc="#ffffff", ec="none", alpha=0.94), zorder=6)

    draw_ball_socket(ax, 7.50, 1.78, 8.25, 1.78, "IEvent\nConsumer", "#dc2626", "h", (0, 0.30))

    # Report Service REST Aggregation (ALL 3 required interfaces!)
    draw_arrow(ax, 13.05, 2.50, 12.65, 3.85, "IOrderQuery", "#059669", ls=":", lw=1.5, label_pos=0.45, label_dx=-0.58, label_dy=0.0)
    ax.annotate("", xy=(2.25, 3.85), xytext=(12.45, 1.05),
                arrowprops=dict(arrowstyle="-|>", color="#059669", ls=":", lw=1.2, connectionstyle="bar,fraction=-0.04"), zorder=1)
    ax.text(6.95, 0.72, "report-service REST Aggregation (also calls IProductCatalog :3002 & IPaymentLedger :3005 — zero shared DB queries)",
            ha="center", fontsize=6.6, color="#059669", fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.09", fc="#ecfdf5", ec="#a7f3d0", alpha=0.95), zorder=5)

    # Bottom caption
    ax.text(0.45, 0.22,
            "Composition Style: Hybrid — Hierarchical (API Gateway), Sequential Saga w/ Stock & Refund Compensation (Cart + Order Cancel), & Event-Driven Pub/Sub (Event Bus → Notification). Dotted green/teal = proxy & REST reads; dashed = AsyncAPI events.",
            fontsize=7.3, color="#334155", fontweight="bold")

    fig.tight_layout()
    fig.savefig(OUT / "uml-component-diagram.png", dpi=170, facecolor=fig.get_facecolor())
    plt.close(fig)


def make_workflow_1_business():
    fig, ax = plt.subplots(figsize=(13.5, 4.1))
    ax.set_xlim(0, 13.5); ax.set_ylim(0, 4.2); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.75, 3.82, "Workflow 1 — End-to-End Business Process (Customer & Admin Lifecycle)", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    steps = [
        ("1. Register\n& Sign In", "auth-service\n(JWT + Role)", "#eff6ff", "#2563eb"),
        ("2. Search &\nBrowse", "catalog-service\n(Filters, SKU)", "#f0f9ff", "#0284c7"),
        ("3. Cart &\nCheckout", "cart-service\n(VAT, Delivery)", "#eef2ff", "#4f46e5"),
        ("4. Reserve &\nSandbox Pay", "catalog + payment\n(Chapa/telebirr)", "#fff7ed", "#ea580c"),
        ("5. Create\nOrder", "order-service\n(State: PAID)", "#faf5ff", "#7c3aed"),
        ("6. Notify User\n& Admin", "event-bus ->\nIn-App/Email/SMS", "#fef2f2", "#dc2626"),
        ("7. Track &\nDeliver", "Admin Updates\n(or Cancel+Refund)", "#ecfdf5", "#059669"),
    ]
    w, h, gap = 1.56, 1.45, 0.27
    sx = 0.45
    for i, (t, s, fc, ec) in enumerate(steps):
        x = sx + i * (w + gap)
        draw_box(ax, x, 1.65, w, h, t, s, fc=fc, ec=ec, fontsize=8.4)
        if i < len(steps) - 1:
            draw_arrow(ax, x + w, 2.38, x + w + gap, 2.38, "", "#334155")

    # Accurate compensation branch returning to Cart & Checkout (Step 3)
    draw_box(ax, 4.35, 0.30, 4.5, 0.78, "Saga Compensation (Payment 402 OR Order Error)",
             "Release stock (catalog-service) · Refund if charged (payment-adapter) · Return to Cart",
             fc="#fee2e2", ec="#dc2626", fontsize=7.6)
    draw_arrow(ax, 6.72, 1.65, 6.72, 1.10, "402 / 5xx", "#dc2626", ls="--", label_pos=0.5, label_dx=0.55, label_dy=0.0)
    draw_arrow(ax, 4.65, 1.08, 4.90, 1.65, "back to cart", "#dc2626", ls="--", label_pos=0.55, label_dx=-0.72, label_dy=0.0)

    fig.tight_layout()
    fig.savefig(OUT / "workflow-1-business.png", dpi=160)
    plt.close(fig)


def make_workflow_2_interaction():
    fig, ax = plt.subplots(figsize=(14.2, 7.6))
    ax.set_xlim(0, 14.2); ax.set_ylim(0, 7.8); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(7.1, 7.45, "Workflow 2 — Checkout Sequence Diagram (Happy Path + Saga Rollback Alternative)", ha="center", fontsize=12.5, fontweight="bold", color="#0f172a")

    actors = [
        (0.90, "Customer\nBrowser"),
        (2.65, "api-gateway\n:3000"),
        (4.40, "cart-service\n:3003"),
        (6.15, "catalog-service\n:3002"),
        (7.90, "payment-adapter\n:3005"),
        (9.65, "order-service\n:3004"),
        (11.40, "event-bus\n:3008"),
        (13.15, "notification-svc\n:3006"),
    ]
    for x, label in actors:
        draw_box(ax, x - 0.72, 6.50, 1.44, 0.65, label, fc="#f1f5f9", ec="#1e293b", fontsize=7.2)
        ax.plot([x, x], [0.45, 6.50], linestyle=":", color="#94a3b8", linewidth=1.2, zorder=1)

    msgs = [
        (0.90, 2.65, 6.12, "1. POST /api/cart/checkout (JWT)", "#2563eb", "-"),
        (2.65, 4.40, 5.75, "2. Forward (strip X-Internal-Key, add X-Correlation-Id)", "#0f766e", "-"),
        (4.40, 6.15, 5.38, "3. POST /catalog/inventory/reserve (X-Internal-Key)", "#0284c7", "-"),
        (6.15, 4.40, 5.02, "4. 200 OK (stock reserved)", "#0284c7", "--"),
        (4.40, 7.90, 4.65, "5. POST /payments/charge (X-Idempotency-Key)", "#ea580c", "-"),
        (7.90, 11.40, 4.28, "6. POST /events/publish (payment.succeeded / failed)", "#ea580c", "-"),
        (11.40, 13.15, 3.92, "7. POST /events/consume (awaited w/ 1 retry)", "#dc2626", "-"),
        (7.90, 4.40, 3.55, "8. 201 SUCCEEDED (tx ref)", "#ea580c", "--"),
        (4.40, 9.65, 3.18, "9. POST /orders (status=PAID)", "#7c3aed", "-"),
        (9.65, 11.40, 2.82, "10. POST /events/publish (order.placed)", "#7c3aed", "-"),
        (11.40, 13.15, 2.48, "11. POST /events/consume (4 notifications)", "#dc2626", "-"),
        (9.65, 4.40, 2.12, "12. 201 Order + TrackingCode", "#7c3aed", "--"),
        (4.40, 2.65, 1.75, "13. 201 Confirmation (cart cleared)", "#059669", "--"),
        (2.65, 0.90, 1.40, "14. 201 HTTP Response to Browser", "#059669", "--"),
    ]
    for x1, x2, y, text, color, ls in msgs:
        draw_arrow(ax, x1, y, x2, y, text, color=color, ls=ls, lw=1.45, label_dy=0.13)

    # UML alt fragment for Saga rollback
    alt_box = FancyBboxPatch((0.55, 0.36), 9.45, 0.80, boxstyle="round,pad=0.02,rounding_size=0.06",
                             facecolor="#fef2f2", edgecolor="#dc2626", linewidth=1.2, linestyle="--", zorder=0)
    ax.add_patch(alt_box)
    ax.text(0.70, 1.03, "alt [payment declined (402) OR order creation fails (5xx)]", fontsize=7.0, fontweight="bold", color="#b91c1c")
    draw_arrow(ax, 4.40, 0.80, 6.15, 0.80, "POST /catalog/inventory/release", "#dc2626", ls="-", lw=1.3, label_dy=0.11)
    draw_arrow(ax, 4.40, 0.50, 7.90, 0.50, "POST /payments/refund (if charged)", "#b91c1c", ls="-", lw=1.3, label_pos=0.72, label_dy=0.09)

    fig.tight_layout()
    fig.savefig(OUT / "workflow-2-interaction.png", dpi=160)
    plt.close(fig)


def make_workflow_3_dataflow():
    fig, ax = plt.subplots(figsize=(13.8, 5.1))
    ax.set_xlim(0, 13.8); ax.set_ylim(0, 5.2); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.9, 4.82, "Workflow 3 — Accurate Data Flow Architecture (REST Encapsulation + Offline Analytics Snapshot)", ha="center", fontsize=12.2, fontweight="bold", color="#0f172a")

    # Isolated DBs owned ONLY by their microservices (NO auth.db -> report-service!)
    services_dbs = [
        ("catalog.db", "catalog-service\n:3002", 3.55, "#f0f9ff", "#0284c7"),
        ("orders.db", "order-service\n:3004", 2.25, "#faf5ff", "#7c3aed"),
        ("payments.db", "payment-adapter\n:3005", 0.95, "#fff7ed", "#ea580c"),
    ]
    for db_name, svc_label, y, fc, ec in services_dbs:
        draw_box(ax, 0.35, y, 1.65, 0.85, db_name, "Isolated SQLite", fc=fc, ec=ec, fontsize=8.0)
        draw_box(ax, 2.55, y, 2.05, 0.85, svc_label, "Owning REST API", fc="#ffffff", ec=ec, fontsize=8.0)
        draw_arrow(ax, 2.00, y + 0.42, 2.55, y + 0.42, "", ec)

    # report-service consumes REST interfaces only
    draw_box(ax, 5.45, 2.00, 2.55, 1.75, "report-service :3007\n(REST Aggregator)", "Filtered Orders + Payments\nDate / Status / Category\nZero direct DB access", fc="#ecfdf5", ec="#059669", fontsize=8.5)
    for _, _, y, _, ec in services_dbs:
        draw_arrow(ax, 4.60, y + 0.42, 5.45, 2.88, "REST", ec, label_pos=0.42, label_dy=0.14)

    draw_box(ax, 8.75, 2.85, 2.15, 0.95, "Live Admin Exports", "PDF 1.4 · XLSX (5 sheets)\nRFC 4180 CSV", fc="#eff6ff", ec="#2563eb", fontsize=8.0)
    draw_arrow(ax, 8.00, 3.05, 8.75, 3.30, "HTTP", "#2563eb", label_dy=0.16)

    # Separate offline batch snapshot path (honestly depicts export-analytics-data.mjs!)
    draw_box(ax, 5.45, 0.35, 3.25, 0.85, "scripts/export-analytics-data.mjs\n(Offline Batch Snapshot Utility)", "Reads 3 DBs directly on disk ->\nanalytics/data/*.csv & .xlsx", fc="#f1f5f9", ec="#334155", fontsize=7.6)
    ax.annotate("", xy=(5.45, 0.78), xytext=(1.18, 0.95),
                arrowprops=dict(arrowstyle="-|>", color="#475569", ls="--", lw=1.2, connectionstyle="angle,angleA=-90,angleB=180,rad=8"), zorder=1)
    ax.text(1.45, 0.52, "offline batch read\n(catalog, orders, payments DBs)", ha="left", fontsize=6.2, color="#475569", fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.08", fc="#f8fafc", ec="none", alpha=0.95), zorder=5)

    draw_box(ax, 9.65, 0.65, 3.7, 1.85, "Python / Google Colab Notebook\n(ecommerce_sales_analysis.ipynb)", "pandas · NumPy · matplotlib\nContinuous 44-day rolling trend\nPayment reconciliation · 4 PNG charts\nLow-stock audit (<=5 vs <=10)", fc="#fffbeb", ec="#b45309", fontsize=8.0)
    draw_arrow(ax, 8.70, 0.78, 9.65, 1.25, "CSV/XLSX", "#b45309", label_dy=-0.20)

    ax.text(6.9, 0.12, "Note: auth.db (users/roles) is never accessed by report-service or the analytics export pipeline — preserving privacy & component encapsulation.",
            ha="center", fontsize=7.3, color="#334155", style="italic")

    fig.tight_layout()
    fig.savefig(OUT / "workflow-3-dataflow.png", dpi=160)
    plt.close(fig)


def make_workflow_4_cicd():
    js_count = count_js_files()
    fig, ax = plt.subplots(figsize=(13.5, 3.8))
    ax.set_xlim(0, 13.5); ax.set_ylim(0, 3.9); ax.axis("off")
    fig.patch.set_facecolor("#ffffff")
    ax.text(6.75, 3.48, "Workflow 4 — GitHub Actions CI Build Validation & Container Deployment", ha="center", fontsize=12.4, fontweight="bold", color="#0f172a")

    stages = [
        ("1. Git Push / PR\n(Recommended)", "Target Policy:\nbranch + PR review", "#f1f5f9", "#334155"),
        ("2. Syntax Check\n(Node 22)", f"npm run check\n{js_count} JS/MJS Files", "#eff6ff", "#2563eb"),
        ("3. Unit, Contract\n& E2E Tests", "node --test\n16/16 Automated", "#eef2ff", "#4f46e5"),
        ("4. Python & Contract\nStructure Check", "38 OpenAPI · 7 AsyncAPI\nanalyze_sales.py", "#fffbeb", "#d97706"),
        ("5. Docker Build\n(CI Gate)", "docker compose\nconfig -q & build", "#f0f9ff", "#0284c7"),
        ("6. Local / Host\nDeployment", "docker compose up\n9 Svcs + Seeder", "#ecfdf5", "#059669"),
    ]
    w, h, gap = 1.90, 1.48, 0.25
    sx = 0.42
    for i, (t, s, fc, ec) in enumerate(stages):
        x = sx + i * (w + gap)
        draw_box(ax, x, 1.25, w, h, t, s, fc=fc, ec=ec, fontsize=8.1)
        if i < len(stages) - 1:
            draw_arrow(ax, x + w, 1.99, x + w + gap, 1.99, "", "#334155")

    ax.text(6.75, 0.62, "Config: .github/workflows/ci.yml  ·  Triggers on push/PR to main, develop, feat/**  ·  CI builds 9 non-root images; Stage 6 runs locally/host via compose up",
            ha="center", fontsize=7.8, color="#475569", style="italic")

    fig.tight_layout()
    fig.savefig(OUT / "workflow-4-cicd.png", dpi=160)
    plt.close(fig)


def make_sprint_burndown():
    total, sprints = load_backlog_stats()
    s1 = sprints.get("Sprint 1", 0)
    s2 = sprints.get("Sprint 2", 0)
    s3 = sprints.get("Sprint 3", 0)
    days = np.array([0, 5, 10, 15])
    remaining = np.array([total, total - s1, total - s1 - s2, 0])
    ideal = np.linspace(total, 0, 4)

    fig, ax = plt.subplots(figsize=(8.8, 4.2))
    ax.plot(days, ideal, "--", color="#94a3b8", linewidth=2, label=f"Linear Ideal ({total} Story Points)")
    ax.plot(days, remaining, "-o", color="#0f766e", linewidth=2.6, markersize=7, label="Planned Remaining After Each Sprint")
    ax.fill_between(days, remaining, alpha=0.12, color="#0f766e")
    for x, y in zip(days, remaining):
        ax.text(x, y + 3.2, f"{y} pts", ha="center", fontsize=8.0, fontweight="bold", color="#0f766e")
    ax.axvline(5, color="#cbd5e1", linestyle=":", linewidth=1.2)
    ax.axvline(10, color="#cbd5e1", linestyle=":", linewidth=1.2)
    ax.text(2.5, total + 7, f"Sprint 1 ({s1} pts)\nCore & Auth", ha="center", fontsize=7.8, color="#475569", fontweight="bold")
    ax.text(7.5, total + 7, f"Sprint 2 ({s2} pts)\nCheckout & Events", ha="center", fontsize=7.8, color="#475569", fontweight="bold")
    ax.text(12.5, total + 7, f"Sprint 3 ({s3} pts)\nReports, CI & Docs", ha="center", fontsize=7.8, color="#475569", fontweight="bold")
    ax.set_title(f"Illustrative 3-Sprint Release Plan — {total} Story Points (from sprint-backlog.csv)", fontsize=11.5, fontweight="bold", pad=16)
    ax.set_xlabel("Planned Working Day (3 × 5-day Sprints)")
    ax.set_ylabel("Remaining Story Points")
    ax.set_xticks([0, 5, 10, 15])
    ax.set_ylim(-3, total + 18)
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
    total, sprints = load_backlog_stats()
    print(f"[OK] Generated 6 accurate diagrams in {OUT} (js_files={count_js_files()}, backlog_pts={total}, sprints={sprints})")
