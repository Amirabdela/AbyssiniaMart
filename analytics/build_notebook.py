"""
Builds a genuinely runnable Google-Colab-ready Jupyter Notebook (.ipynb) where EVERY
code cell contains complete executable logic (including matplotlib plotting code),
and executes each code cell locally against analytics/data/*.csv to capture genuine
stdout outputs and PNG charts!
"""
import base64
import contextlib
import io
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

BASE = Path(__file__).resolve().parent


def md_cell(source):
    return {"cell_type": "markdown", "metadata": {}, "source": source.splitlines(keepends=True)}


def run_and_build_code_cell(source, ns, exec_num):
    buf = io.StringIO()
    plt.close("all")
    with contextlib.redirect_stdout(buf):
        exec(compile(source, f"<cell-{exec_num}>", "exec"), ns)
    outputs = []
    stdout_text = buf.getvalue()
    if stdout_text:
        outputs.append({"output_type": "stream", "name": "stdout", "text": stdout_text.splitlines(keepends=True)})

    for fig_num in plt.get_fignums():
        fig = plt.figure(fig_num)
        img_buf = io.BytesIO()
        fig.savefig(img_buf, format="png", dpi=140, bbox_inches="tight")
        b64 = base64.b64encode(img_buf.getvalue()).decode("ascii")
        outputs.append({
            "output_type": "display_data",
            "data": {"image/png": b64, "text/plain": [f"<Figure size {int(fig.get_figwidth()*100)}x{int(fig.get_figheight()*100)}>"]},
            "metadata": {},
        })
    plt.close("all")

    return {
        "cell_type": "code",
        "execution_count": exec_num,
        "metadata": {},
        "outputs": outputs,
        "source": source.splitlines(keepends=True),
    }


def main():
    cells_spec = [
        ("md", (
            "# AbyssiniaMart E-Commerce Platform — Sales & Payment Analytics\n"
            "**Course:** SWEG5107 – Software Component Design (AASTU)  \n"
            "**Group:** Group 5 (6 Members) · **Project:** P2 — E-Commerce Platform  \n"
            "**Tool Chosen (Section 3):** Python (`pandas`, `NumPy`, `matplotlib`, optional `seaborn`) + Google Colab  \n"
            "**Data Notice:** 100% synthetic demo dataset exported from isolated service SQLite databases (`scripts/export-analytics-data.mjs`)."
        )),
        ("code", (
            "from pathlib import Path\n"
            "import numpy as np\n"
            "import pandas as pd\n"
            "import matplotlib.pyplot as plt\n\n"
            "try:\n"
            "    import seaborn as sns\n"
            "    sns.set_theme(style='whitegrid')\n"
            "except ImportError:\n"
            "    plt.style.use('ggplot')\n\n"
            "# Resolve CSV directory automatically (local repo or Google Colab root upload)\n"
            "candidates = [Path('data'), Path('analytics/data'), Path('.')]\n"
            "DATA_DIR = next((d for d in candidates if (d / 'orders.csv').exists()), None)\n"
            "if DATA_DIR is None:\n"
            "    try:\n"
            "        from google.colab import files\n"
            "        print('Upload orders.csv, order_items.csv, payments.csv, products.csv:')\n"
            "        files.upload()\n"
            "        DATA_DIR = Path('.')\n"
            "    except ImportError as exc:\n"
            "        raise FileNotFoundError('Place CSV files in data/ or analytics/data/ before running.') from exc\n\n"
            "orders = pd.read_csv(DATA_DIR / 'orders.csv')\n"
            "items = pd.read_csv(DATA_DIR / 'order_items.csv')\n"
            "payments = pd.read_csv(DATA_DIR / 'payments.csv')\n"
            "products = pd.read_csv(DATA_DIR / 'products.csv')\n\n"
            "print(f'Loaded {len(orders)} orders, {len(items)} order items, {len(payments)} payments, {len(products)} products from {DATA_DIR}')"
        )),
        ("md", "## 1. Data Cleaning, Core KPIs & Payment Reconciliation"),
        ("code", (
            "orders['order_date'] = pd.to_datetime(orders['order_date'])\n"
            "payments['payment_date'] = pd.to_datetime(payments['payment_date'])\n"
            "orders['is_cancelled'] = orders['status'] == 'CANCELLED'\n"
            "active_orders = orders[~orders['is_cancelled']].copy()\n"
            "cancelled_nums = set(orders.loc[orders['is_cancelled'], 'order_number'])\n"
            "active_items = items[items['status'] != 'CANCELLED'].copy()\n\n"
            "succeeded_pay_vol = payments.loc[payments['status'] == 'SUCCEEDED', 'amount_etb'].sum()\n"
            "cancelled_paid = payments.loc[(payments['status'] == 'SUCCEEDED') & (payments['order_number'].isin(cancelled_nums)), 'amount_etb'].sum()\n\n"
            "print(f\"Active Orders: {len(active_orders)} / {len(orders)} (Cancelled: {len(cancelled_nums)}, {orders['is_cancelled'].mean()*100:.1f}%)\")\n"
            "print(f\"Active Units Sold: {int(active_items['quantity'].sum())}\")\n"
            "print(f\"Active Order Revenue (ETB): {active_orders['total_etb'].sum():,.2f}\")\n"
            "print(f\"Average Order Value (ETB): {active_orders['total_etb'].mean():,.2f}\")\n"
            "print(f\"Median Order Value (ETB): {active_orders['total_etb'].median():,.2f}\")\n"
            "print(f\"Payment Success Rate (%): {(payments['status'] == 'SUCCEEDED').mean()*100:.1f}%\")\n"
            "print(f\"Succeeded Payment Volume (ETB): {succeeded_pay_vol:,.2f} (includes ETB {cancelled_paid:,.2f} from historical cancelled orders prior to refund flow)\")"
        )),
        ("md", "## 2. Daily Sales Revenue Trend (Continuous Calendar Days) & NumPy Linear Fit"),
        ("code", (
            "daily_raw = active_orders.groupby('order_date').agg(revenue_etb=('total_etb', 'sum')).sort_index()\n"
            "full_range = pd.date_range(orders['order_date'].min(), orders['order_date'].max(), freq='D')\n"
            "daily = daily_raw.reindex(full_range, fill_value=0).rename_axis('order_date').reset_index()\n"
            "daily['rolling_7d'] = daily['revenue_etb'].rolling(7, min_periods=1).mean()\n"
            "x_idx = np.arange(len(daily))\n"
            "slope, intercept = np.polyfit(x_idx, daily['revenue_etb'].to_numpy(), 1)\n"
            "daily['trend'] = slope * x_idx + intercept\n"
            "print(f'Calendar span: {len(daily)} days | Linear trend slope: {slope:+.2f} ETB/day')\n\n"
            "fig, ax = plt.subplots(figsize=(9.5, 4.3))\n"
            "ax.bar(daily['order_date'], daily['revenue_etb'], alpha=0.38, color='#0f766e', label='Daily Revenue (ETB)')\n"
            "ax.plot(daily['order_date'], daily['rolling_7d'], color='#0f766e', linewidth=2.3, label='7-Day Rolling Avg')\n"
            "ax.plot(daily['order_date'], daily['trend'], '--', color='#f59e0b', linewidth=2, label=f'Linear Trend ({slope:+.0f} ETB/day)')\n"
            "ax.set_title('Daily Sales Revenue Trend & 7-Day Rolling Average (ETB)', fontweight='bold')\n"
            "ax.set_ylabel('Revenue (ETB)')\n"
            "ax.set_xlabel('Order Date (Continuous Calendar Days)')\n"
            "ax.legend(frameon=True)\n"
            "fig.autofmt_xdate()\n"
            "fig.tight_layout()"
        )),
        ("md", "## 3. Revenue by Category & Top 8 Products"),
        ("code", (
            "by_cat = active_items.groupby('category')['line_total_etb'].sum().sort_values(ascending=True)\n"
            "by_prod = active_items.groupby('product_name')['line_total_etb'].sum().sort_values(ascending=True).tail(8)\n"
            "print('Top category:', by_cat.index[-1])\n"
            "print(by_cat.sort_values(ascending=False).to_string())\n\n"
            "fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.5))\n"
            "by_cat.plot(kind='barh', ax=ax1, color='#2563eb')\n"
            "ax1.set_title('Revenue by Category (Active Orders, ETB)', fontweight='bold')\n"
            "ax1.set_xlabel('Revenue (ETB)')\n"
            "by_prod_short = by_prod.copy()\n"
            "by_prod_short.index = [s[:28] + '...' if len(s) > 31 else s for s in by_prod_short.index]\n"
            "by_prod_short.plot(kind='barh', ax=ax2, color='#0f766e')\n"
            "ax2.set_title('Top 8 Products by Revenue (ETB)', fontweight='bold')\n"
            "ax2.set_xlabel('Revenue (ETB)')\n"
            "fig.tight_layout()"
        )),
        ("md", "## 4. Order Status Breakdown & City Revenue"),
        ("code", (
            "status_counts = orders['status'].value_counts()\n"
            "by_city = active_orders.groupby('customer_city')['total_etb'].sum().sort_values(ascending=False)\n"
            "print('Order status counts:')\n"
            "print(status_counts.to_string())\n"
            "print('Top city by revenue:', by_city.index[0])\n\n"
            "fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.2))\n"
            "colors = ['#16a34a', '#06b6d4', '#7c3aed', '#2563eb', '#dc2626', '#f59e0b']\n"
            "ax1.pie(status_counts.values, labels=status_counts.index, autopct='%1.1f%%', startangle=140,\n"
            "        colors=colors[:len(status_counts)], wedgeprops={'edgecolor': 'white', 'linewidth': 1.5})\n"
            "ax1.set_title('Order Status Distribution', fontweight='bold')\n"
            "by_city.plot(kind='bar', ax=ax2, color='#7c3aed')\n"
            "ax2.set_title('Active Revenue by City (ETB)', fontweight='bold')\n"
            "ax2.set_ylabel('Revenue (ETB)')\n"
            "ax2.tick_params(axis='x', rotation=25)\n"
            "fig.tight_layout()"
        )),
        ("md", "## 5. Sandbox Payment Gateway Success Rate & Volume"),
        ("code", (
            "pay_summary = payments.groupby('provider').agg(\n"
            "    attempts=('transaction_id', 'count'),\n"
            "    succeeded=('status', lambda s: int((s == 'SUCCEEDED').sum())),\n"
            "    failed=('status', lambda s: int((s == 'FAILED').sum())),\n"
            "    volume_etb=('amount_etb', lambda s: float(s[payments.loc[s.index, 'status'] == 'SUCCEEDED'].sum())),\n"
            ").reset_index()\n"
            "pay_summary['success_rate_pct'] = (pay_summary['succeeded'] / pay_summary['attempts'] * 100).round(1)\n"
            "print(pay_summary.to_string(index=False))\n\n"
            "fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.2))\n"
            "ax1.bar(pay_summary['provider'], pay_summary['success_rate_pct'], color=['#3b5b92', '#1e8f7e', '#38a169'][:len(pay_summary)])\n"
            "ax1.set_ylim(0, 108)\n"
            "for i, row in pay_summary.iterrows():\n"
            "    ax1.text(i, row['success_rate_pct'] + 2, f\"{row['success_rate_pct']}%\", ha='center', fontweight='bold')\n"
            "ax1.set_title('Payment Success Rate by Sandbox Adapter', fontweight='bold')\n"
            "ax1.set_ylabel('Success Rate (%)')\n"
            "ax2.bar(pay_summary['provider'], pay_summary['volume_etb'], color=['#4b79a1', '#2f8f83', '#256d85'][:len(pay_summary)])\n"
            "ax2.set_title('Processed Sandbox Volume (ETB)*', fontweight='bold')\n"
            "ax2.set_ylabel('Volume (ETB)')\n"
            "ax2.set_xlabel('*Includes historical cancelled orders prior to refund flow')\n"
            "fig.tight_layout()"
        )),
        ("md", "## 6. Low-Stock Inventory Audit (Critical ≤5 vs Watch ≤10)"),
        ("code", (
            "critical_skus = products[products['stock'] <= 5][['sku', 'name', 'stock']]\n"
            "watch_skus = products[products['stock'] <= 10][['sku', 'name', 'stock']]\n"
            "print('Critical SKUs (<=5 units — triggers catalog-service stock.low event):')\n"
            "print(critical_skus.to_string(index=False))\n"
            "print('\\nWatch-list SKUs (<=10 units — flagged in report-service):')\n"
            "print(watch_skus.to_string(index=False))"
        )),
    ]

    # Execute cells cleanly from inside analytics/ so relative Path('data') resolves naturally
    ns = {"__name__": "__main__"}
    built_cells = []
    exec_counter = 0

    import os
    prev_cwd = os.getcwd()
    try:
        os.chdir(str(BASE))
        for kind, content in cells_spec:
            if kind == "md":
                built_cells.append(md_cell(content))
            else:
                exec_counter += 1
                built_cells.append(run_and_build_code_cell(content, ns, exec_counter))
    finally:
        os.chdir(prev_cwd)

    nb = {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": f"{sys.version_info.major}.{sys.version_info.minor}"},
            "colab": {"name": "AbyssiniaMart_Sales_Analysis_Group5_P2.ipynb", "provenance": []},
        },
        "cells": built_cells,
    }

    out_path = BASE / "ecommerce_sales_analysis.ipynb"
    out_path.write_text(json.dumps(nb, indent=2), encoding="utf-8")
    print(f"[OK] Executed {exec_counter} code cells and wrote runnable Colab notebook to {out_path} ({out_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
