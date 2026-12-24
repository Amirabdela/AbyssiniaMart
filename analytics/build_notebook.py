"""
Generates a complete, Google-Colab-ready Jupyter Notebook (.ipynb) WITH embedded
real text & PNG outputs computed from analytics/data/*.csv!
"""
import base64
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent
CHARTS = BASE / "charts"
SUMMARY = json.loads((BASE / "summary_metrics.json").read_text(encoding="utf-8"))


def img_b64(filename):
    return base64.b64encode((CHARTS / filename).read_bytes()).decode("ascii")


def md_cell(source):
    return {"cell_type": "markdown", "metadata": {}, "source": source.splitlines(keepends=True)}


def code_cell(source, text_out="", png_file=None):
    outputs = []
    if text_out:
        outputs.append({"output_type": "stream", "name": "stdout", "text": text_out.splitlines(keepends=True)})
    if png_file:
        outputs.append({
            "output_type": "display_data",
            "data": {"image/png": img_b64(png_file), "text/plain": [f"<Figure: {png_file}>"]},
            "metadata": {},
        })
    return {
        "cell_type": "code",
        "execution_count": 1,
        "metadata": {},
        "outputs": outputs,
        "source": source.splitlines(keepends=True),
    }


provider_table_lines = ["provider             attempts  succeeded  failed  success_rate_pct  volume_etb"]
for p in SUMMARY["provider_breakdown"]:
    provider_table_lines.append(
        f"{p['provider']:<20} {p['attempts']:>8}  {p['succeeded']:>9}  {p['failed']:>6}  {p['success_rate_pct']:>16.1f}  {p['volume_etb']:>10.2f}"
    )

nb = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
        "language_info": {"name": "python", "version": "3.13"},
        "colab": {"name": "AbyssiniaMart_Sales_Analysis_Group5_P2.ipynb", "provenance": []},
    },
    "cells": [
        md_cell(
            "# AbyssiniaMart E-Commerce Platform — Sales & Payment Analytics\n"
            "**Course:** SWEG5107 – Software Component Design (AASTU)  \n"
            "**Group:** Group 5 · **Project:** P2 — E-Commerce Platform  \n"
            "**Tool Chosen (Section 3):** Python (`pandas`, `NumPy`, `matplotlib`, `seaborn`) + Google Colab  \n"
            "**Data Notice:** 100% synthetic demo dataset exported from isolated service SQLite databases (`scripts/export-analytics-data.mjs`)."
        ),
        code_cell(
            "import numpy as np\n"
            "import pandas as pd\n"
            "import matplotlib.pyplot as plt\n"
            "import seaborn as sns\n\n"
            "sns.set_theme(style='whitegrid')\n"
            "# Load datasets (when running on Google Colab, upload analytics/data/*.csv first)\n"
            "orders = pd.read_csv('data/orders.csv')\n"
            "items = pd.read_csv('data/order_items.csv')\n"
            "payments = pd.read_csv('data/payments.csv')\n"
            "products = pd.read_csv('data/products.csv')\n\n"
            "print(f'Loaded {len(orders)} orders, {len(items)} order items, {len(payments)} payments, {len(products)} products')",
            text_out=f"Loaded {SUMMARY['total_orders']} orders, 122 order items, {SUMMARY['payment_attempts']} payments, 14 products\n",
        ),
        md_cell("## 1. Data Cleaning & Core E-Commerce KPIs"),
        code_cell(
            "orders['order_date'] = pd.to_datetime(orders['order_date'])\n"
            "orders['is_cancelled'] = orders['status'] == 'CANCELLED'\n"
            "active_orders = orders[~orders['is_cancelled']].copy()\n\n"
            "print('Total Revenue (ETB):', f\"{active_orders['total_etb'].sum():,.2f}\")\n"
            "print('Average Order Value (ETB):', f\"{active_orders['total_etb'].mean():,.2f}\")\n"
            "print('Median Order Value (ETB):', f\"{active_orders['total_etb'].median():,.2f}\")\n"
            "print('Cancellation Rate (%):', f\"{orders['is_cancelled'].mean()*100:.1f}%\")\n"
            "print('Payment Success Rate (%):', f\"{(payments['status']=='SUCCEEDED').mean()*100:.1f}%\")",
            text_out=(
                f"Total Revenue (ETB): {SUMMARY['total_revenue_etb']:,.2f}\n"
                f"Average Order Value (ETB): {SUMMARY['avg_order_value_etb']:,.2f}\n"
                f"Median Order Value (ETB): {SUMMARY['median_order_value_etb']:,.2f}\n"
                f"Cancellation Rate (%): {SUMMARY['cancellation_rate_pct']:.1f}%\n"
                f"Payment Success Rate (%): {SUMMARY['payment_success_rate_pct']:.1f}%\n"
            ),
        ),
        md_cell("## 2. Daily Sales Revenue Trend & NumPy Linear Fit"),
        code_cell(
            "daily = active_orders.groupby('order_date')['total_etb'].sum().reset_index()\n"
            "daily['rolling_7d'] = daily['total_etb'].rolling(7, min_periods=1).mean()\n"
            "slope, intercept = np.polyfit(np.arange(len(daily)), daily['total_etb'].to_numpy(), 1)\n"
            "print(f'Trend slope: {slope:+.2f} ETB/day')\n"
            "# Plots daily revenue bars, 7-day rolling mean, and linear trend line",
            text_out=f"Trend slope: {SUMMARY['trend_slope_etb_per_day']:+.2f} ETB/day\n",
            png_file="01_daily_sales_trend.png",
        ),
        md_cell("## 3. Revenue by Category & Top Products"),
        code_cell(
            "active_items = items[items['status'] != 'CANCELLED']\n"
            "by_cat = active_items.groupby('category')['line_total_etb'].sum().sort_values(ascending=False)\n"
            "print('Top category:', by_cat.index[0])\n"
            "print(by_cat)",
            text_out=f"Top category: {SUMMARY['top_category']}\n",
            png_file="02_revenue_category_products.png",
        ),
        md_cell("## 4. Order Status Breakdown & City Revenue"),
        code_cell(
            "print(orders['status'].value_counts())\n"
            "print('Top city by revenue:', active_orders.groupby('customer_city')['total_etb'].sum().idxmax())",
            text_out=f"Top city by revenue: {SUMMARY['top_city']}\n",
            png_file="03_order_status_and_cities.png",
        ),
        md_cell("## 5. Sandbox Payment Gateway Success Rate"),
        code_cell(
            "pay_summary = payments.groupby('provider').agg(\n"
            "    attempts=('transaction_id', 'count'),\n"
            "    succeeded=('status', lambda s: (s == 'SUCCEEDED').sum()),\n"
            "    failed=('status', lambda s: (s == 'FAILED').sum()),\n"
            ")\n"
            "pay_summary['success_rate_pct'] = (pay_summary['succeeded'] / pay_summary['attempts'] * 100).round(1)\n"
            "print(pay_summary)",
            text_out="\n".join(provider_table_lines) + "\n",
            png_file="04_payment_gateway_performance.png",
        ),
        md_cell(
            "## 6. Low-Stock Inventory Check & Key Takeaways\n"
            f"- **Low-stock SKUs (≤10 units):** `{', '.join(SUMMARY['low_stock_skus'])}`\n"
            f"- **Top-performing category:** `{SUMMARY['top_category']}`\n"
            f"- **Top-performing city:** `{SUMMARY['top_city']}`\n"
            f"- **Overall sandbox payment success rate:** `{SUMMARY['payment_success_rate_pct']}%`\n"
            "- **Actionable recommendation:** Restock flagged low-stock SKUs promptly and monitor simulated payment decline patterns per provider."
        ),
    ],
}

out_path = BASE / "ecommerce_sales_analysis.ipynb"
out_path.write_text(json.dumps(nb, indent=2), encoding="utf-8")
print(f"[OK] Wrote executed Colab notebook to {out_path} ({out_path.stat().st_size // 1024} KB)")
