"""
AbyssiniaMart Sales & Payment Data Analysis (Tool #2: Python / pandas / NumPy)
Course: SWEG5107 Software Component Design — Group 5 (P2)
Outputs publication-ready charts to analytics/charts/ and summary JSON.
"""
import json
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

try:
    import seaborn as sns
    sns.set_theme(style="whitegrid", palette="deep")
    HAS_SEABORN = True
except ImportError:
    plt.style.use("ggplot")
    HAS_SEABORN = False

BASE = Path(__file__).resolve().parent
DATA_DIR = BASE / "data"
CHARTS_DIR = BASE / "charts"
CHARTS_DIR.mkdir(parents=True, exist_ok=True)


def run_analysis():
    orders = pd.read_csv(DATA_DIR / "orders.csv")
    items = pd.read_csv(DATA_DIR / "order_items.csv")
    payments = pd.read_csv(DATA_DIR / "payments.csv")
    products = pd.read_csv(DATA_DIR / "products.csv")

    # Data cleaning & feature engineering
    orders["order_date"] = pd.to_datetime(orders["order_date"])
    payments["payment_date"] = pd.to_datetime(payments["payment_date"])
    orders["is_cancelled"] = orders["status"] == "CANCELLED"
    active_orders = orders[~orders["is_cancelled"]].copy()
    cancelled_orders = orders[orders["is_cancelled"]].copy()
    active_items = items[items["status"] != "CANCELLED"].copy()

    # Core KPIs & Payment-to-Revenue Reconciliation
    total_revenue = float(active_orders["total_etb"].sum())
    avg_order_value = float(active_orders["total_etb"].mean()) if len(active_orders) else 0.0
    median_order_value = float(active_orders["total_etb"].median()) if len(active_orders) else 0.0
    total_units_active = int(active_items["quantity"].sum()) if len(active_items) else 0
    cancellation_rate = float(orders["is_cancelled"].mean() * 100) if len(orders) else 0.0
    payment_success_rate = float((payments["status"] == "SUCCEEDED").mean() * 100) if len(payments) else 0.0

    succeeded_payment_volume = float(payments.loc[payments["status"] == "SUCCEEDED", "amount_etb"].sum())
    cancelled_order_nums = set(cancelled_orders["order_number"].tolist())
    cancelled_paid_amount = float(
        payments.loc[(payments["status"] == "SUCCEEDED") & (payments["order_number"].isin(cancelled_order_nums)), "amount_etb"].sum()
    )

    # 1. Daily Sales Trend on CONTINUOUS calendar dates + true 7-day rolling mean + ETB/day linear trend
    daily_raw = (
        active_orders.groupby("order_date")
        .agg(revenue_etb=("total_etb", "sum"), orders=("order_number", "count"))
        .sort_index()
    )
    full_range = pd.date_range(orders["order_date"].min(), orders["order_date"].max(), freq="D")
    daily = daily_raw.reindex(full_range, fill_value=0).rename_axis("order_date").reset_index()
    daily["rolling_7d"] = daily["revenue_etb"].rolling(window=7, min_periods=1).mean()
    x_idx = np.arange(len(daily))
    slope, intercept = np.polyfit(x_idx, daily["revenue_etb"].to_numpy(), 1)
    daily["trend"] = slope * x_idx + intercept

    fig, ax = plt.subplots(figsize=(9.5, 4.4))
    ax.bar(daily["order_date"], daily["revenue_etb"], alpha=0.38, color="#0f766e", label="Daily Revenue (ETB)")
    ax.plot(daily["order_date"], daily["rolling_7d"], color="#0f766e", linewidth=2.4, label="7-Day Rolling Avg")
    ax.plot(daily["order_date"], daily["trend"], "--", color="#f59e0b", linewidth=2, label=f"Linear Trend ({slope:+.0f} ETB/day)")
    ax.set_title("Daily Sales Revenue Trend & 7-Day Rolling Average (ETB)", fontsize=13, fontweight="bold", pad=12)
    ax.set_ylabel("Revenue (ETB)")
    ax.set_xlabel("Order Date (Continuous Calendar Days)")
    ax.legend(frameon=True)
    fig.autofmt_xdate()
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "01_daily_sales_trend.png", dpi=150)
    plt.close(fig)

    # 2. Revenue by Category & Top 8 Products
    by_cat = active_items.groupby("category")["line_total_etb"].sum().sort_values(ascending=True)
    by_prod = active_items.groupby("product_name")["line_total_etb"].sum().sort_values(ascending=True).tail(8)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.6))
    by_cat.plot(kind="barh", ax=ax1, color="#2563eb")
    ax1.set_title("Revenue by Category (Active Orders, ETB)", fontsize=12, fontweight="bold")
    ax1.set_xlabel("Revenue (ETB)")
    ax1.set_ylabel("")

    by_prod.index = [s[:28] + "..." if len(s) > 31 else s for s in by_prod.index]
    by_prod.plot(kind="barh", ax=ax2, color="#0f766e")
    ax2.set_title("Top 8 Products by Revenue (ETB)", fontsize=12, fontweight="bold")
    ax2.set_xlabel("Revenue (ETB)")
    ax2.set_ylabel("")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "02_revenue_category_products.png", dpi=150)
    plt.close(fig)

    # 3. Order Status Distribution & City Breakdown
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.3))
    status_counts = orders["status"].value_counts()
    colors = ["#16a34a", "#06b6d4", "#7c3aed", "#2563eb", "#dc2626", "#f59e0b"]
    ax1.pie(
        status_counts.values,
        labels=status_counts.index,
        autopct="%1.1f%%",
        startangle=140,
        colors=colors[: len(status_counts)],
        wedgeprops={"edgecolor": "white", "linewidth": 1.5},
    )
    ax1.set_title("Order Status Distribution", fontsize=12, fontweight="bold")

    by_city = active_orders.groupby("customer_city")["total_etb"].sum().sort_values(ascending=False)
    by_city.plot(kind="bar", ax=ax2, color="#7c3aed")
    ax2.set_title("Active Revenue by City (ETB)", fontsize=12, fontweight="bold")
    ax2.set_ylabel("Revenue (ETB)")
    ax2.set_xlabel("")
    ax2.tick_params(axis="x", rotation=25)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "03_order_status_and_cities.png", dpi=150)
    plt.close(fig)

    # 4. Sandbox Payment Gateway Reliability
    pay_summary = (
        payments.groupby("provider")
        .agg(
            attempts=("transaction_id", "count"),
            succeeded=("status", lambda s: int((s == "SUCCEEDED").sum())),
            failed=("status", lambda s: int((s == "FAILED").sum())),
            volume_etb=("amount_etb", lambda s: float(s[payments.loc[s.index, "status"] == "SUCCEEDED"].sum())),
        )
        .reset_index()
    )
    pay_summary["success_rate_pct"] = (pay_summary["succeeded"] / pay_summary["attempts"] * 100).round(1)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.2))
    palette1 = ["#3b5b92", "#1e8f7e", "#38a169"]
    palette2 = ["#4b79a1", "#2f8f83", "#256d85"]
    if HAS_SEABORN:
        sns.barplot(data=pay_summary, x="provider", y="success_rate_pct", hue="provider", legend=False, palette="viridis", ax=ax1)
        sns.barplot(data=pay_summary, x="provider", y="volume_etb", hue="provider", legend=False, palette="crest", ax=ax2)
    else:
        ax1.bar(pay_summary["provider"], pay_summary["success_rate_pct"], color=palette1[: len(pay_summary)])
        ax2.bar(pay_summary["provider"], pay_summary["volume_etb"], color=palette2[: len(pay_summary)])
    ax1.set_ylim(0, 108)
    for i, row in pay_summary.iterrows():
        ax1.text(i, row["success_rate_pct"] + 2, f"{row['success_rate_pct']}%", ha="center", fontweight="bold")
    ax1.set_title("Payment Success Rate by Sandbox Adapter", fontsize=12, fontweight="bold")
    ax1.set_ylabel("Success Rate (%)")
    ax1.set_xlabel("")
    ax2.set_title("Processed Sandbox Volume (ETB)*", fontsize=12, fontweight="bold")
    ax2.set_ylabel("Volume (ETB)")
    ax2.set_xlabel("*Includes historical cancelled orders prior to refund flow")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "04_payment_gateway_performance.png", dpi=150)
    plt.close(fig)

    summary = {
        "total_orders": int(len(orders)),
        "active_orders": int(len(active_orders)),
        "cancelled_orders": int(orders["is_cancelled"].sum()),
        "total_order_items": int(len(items)),
        "total_products": int(len(products)),
        "total_units_sold_active": total_units_active,
        "cancellation_rate_pct": round(cancellation_rate, 1),
        "total_revenue_etb": round(total_revenue, 2),
        "succeeded_payment_volume_etb": round(succeeded_payment_volume, 2),
        "cancelled_paid_amount_etb": round(cancelled_paid_amount, 2),
        "avg_order_value_etb": round(avg_order_value, 2),
        "median_order_value_etb": round(median_order_value, 2),
        "payment_attempts": int(len(payments)),
        "payment_success_rate_pct": round(payment_success_rate, 1),
        "calendar_days_span": int(len(daily)),
        "low_stock_critical_skus_le5": products[products["stock"] <= 5]["sku"].tolist(),
        "low_stock_watch_skus_le10": products[products["stock"] <= 10]["sku"].tolist(),
        "top_category": str(by_cat.index[-1]) if len(by_cat) else "N/A",
        "top_city": str(by_city.index[0]) if len(by_city) else "N/A",
        "trend_slope_etb_per_day": round(float(slope), 2),
        "provider_breakdown": pay_summary.to_dict(orient="records"),
    }

    (BASE / "summary_metrics.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    print(f"\n[OK] Saved 4 charts to {CHARTS_DIR} (seaborn={'yes' if HAS_SEABORN else 'fallback-matplotlib'})")
    return summary


if __name__ == "__main__":
    run_analysis()
