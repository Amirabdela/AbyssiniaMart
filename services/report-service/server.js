import { pathToFileURL } from 'node:url';
import { createRouter, createServiceServer } from '../../shared/http.js';
import { createLogger } from '../../shared/logger.js';
import { isInternalRequest, requireRole } from '../../shared/auth-middleware.js';
import { callService } from '../../shared/service-client.js';
import { generatePdfReport } from '../../shared/pdf-writer.js';
import { generateXlsxWorkbook } from '../../shared/xlsx-writer.js';
import { generateCsv } from '../../shared/csv-writer.js';

/**
 * REPORT-SERVICE COMPONENT (Port 3007)
 * Reusable Report Management & Export Component.
 * Reads ONLY through REST contracts from order-service, catalog-service, and payment-adapter
 * (strict database-per-component isolation — zero direct cross-DB queries!).
 * Supports filters (from, to, status, category) and exports: JSON, PDF 1.4, Excel .xlsx, CSV.
 */
export function createReportApp(options = {}) {
  const logger = createLogger('report-service');
  const orderUrl = options.orderUrl || process.env.ORDER_SERVICE_URL || 'http://localhost:3004';
  const catalogUrl = options.catalogUrl || process.env.CATALOG_SERVICE_URL || 'http://localhost:3002';
  const paymentUrl = options.paymentUrl || process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005';

  async function buildSalesReport(query = {}, correlationId) {
    const orderParams = new URLSearchParams();
    if (query.from) orderParams.set('from', query.from);
    if (query.to) orderParams.set('to', query.to);
    if (query.status && query.status !== 'all') orderParams.set('status', query.status);

    const [ordersRes, paymentsRes, catalogRes] = await Promise.all([
      callService(orderUrl, `/orders?${orderParams.toString()}`, { internal: true, correlationId }),
      callService(paymentUrl, '/payments/transactions', { internal: true, correlationId }),
      callService(catalogUrl, '/catalog/products', { correlationId }),
    ]);

    let orders = ordersRes.orders || [];
    let transactions = paymentsRes.transactions || [];
    const products = catalogRes.products || [];
    const categoryFilter = query.category && query.category !== 'all' ? query.category : null;
    const statusFilter = query.status && query.status !== 'all' ? String(query.status).toUpperCase() : null;

    if (categoryFilter) {
      orders = orders.filter((o) => o.items.some((i) => i.category === categoryFilter));
    }

    // Apply matching date/order filters to payment transactions so KPIs stay consistent
    if (query.from) {
      transactions = transactions.filter((t) => String(t.createdAt) >= String(query.from));
    }
    if (query.to) {
      const toBound = String(query.to).length === 10 ? `${query.to}T23:59:59.999Z` : String(query.to);
      transactions = transactions.filter((t) => String(t.createdAt) <= toBound);
    }
    if (statusFilter || categoryFilter) {
      const matchingOrderNumbers = new Set(orders.map((o) => o.orderNumber));
      transactions = transactions.filter((t) => matchingOrderNumbers.has(t.orderNumber));
    }

    const activeOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const totalRevenueEtb = Number(activeOrders.reduce((s, o) => s + Number(o.totalEtb || 0), 0).toFixed(2));
    const avgOrderValueEtb = activeOrders.length ? Number((totalRevenueEtb / activeOrders.length).toFixed(2)) : 0;
    const totalUnitsSold = activeOrders.reduce(
      (s, o) => s + o.items.reduce((acc, i) => acc + Number(i.quantity || 0), 0),
      0
    );

    // Sales by product
    const byProductMap = new Map();
    const byCategoryMap = new Map();
    const byDayMap = new Map();
    const byStatusMap = new Map();

    for (const o of orders) {
      byStatusMap.set(o.status, (byStatusMap.get(o.status) || 0) + 1);
      if (o.status === 'CANCELLED') continue;

      const day = String(o.createdAt).slice(0, 10);
      const dayEntry = byDayMap.get(day) || { date: day, orders: 0, revenueEtb: 0 };
      dayEntry.orders += 1;
      dayEntry.revenueEtb = Number((dayEntry.revenueEtb + Number(o.totalEtb || 0)).toFixed(2));
      byDayMap.set(day, dayEntry);

      for (const item of o.items) {
        if (categoryFilter && item.category !== categoryFilter) continue;
        const pKey = item.productId || item.name;
        const pEntry = byProductMap.get(pKey) || {
          productId: pKey,
          name: item.name,
          category: item.category || 'General',
          unitsSold: 0,
          revenueEtb: 0,
        };
        const lineRev = Number(item.lineTotalEtb ?? Number(item.unitPriceEtb || 0) * Number(item.quantity || 0));
        pEntry.unitsSold += Number(item.quantity || 0);
        pEntry.revenueEtb = Number((pEntry.revenueEtb + lineRev).toFixed(2));
        byProductMap.set(pKey, pEntry);

        const cKey = item.category || 'General';
        const cEntry = byCategoryMap.get(cKey) || { category: cKey, unitsSold: 0, revenueEtb: 0 };
        cEntry.unitsSold += Number(item.quantity || 0);
        cEntry.revenueEtb = Number((cEntry.revenueEtb + lineRev).toFixed(2));
        byCategoryMap.set(cKey, cEntry);
      }
    }

    // Payment provider breakdown (filtered consistently with report filters)
    const providerMap = new Map();
    let txSucceededTotal = 0;
    let txRefundedTotal = 0;
    for (const tx of transactions) {
      const pEntry = providerMap.get(tx.provider) || { provider: tx.provider, total: 0, succeeded: 0, failed: 0, refunded: 0, volumeEtb: 0 };
      pEntry.total += 1;
      if (tx.status === 'SUCCEEDED') {
        pEntry.succeeded += 1;
        txSucceededTotal += 1;
        pEntry.volumeEtb = Number((pEntry.volumeEtb + Number(tx.amountEtb || 0)).toFixed(2));
      } else if (tx.status === 'REFUNDED') {
        pEntry.refunded += 1;
        txRefundedTotal += 1;
      } else {
        pEntry.failed += 1;
      }
      providerMap.set(tx.provider, pEntry);
    }

    const salesByProvider = Array.from(providerMap.values()).map((p) => ({
      ...p,
      successRatePct: p.total ? Number(((p.succeeded / p.total) * 100).toFixed(1)) : 0,
    }));
    const paymentSuccessRatePct = transactions.length
      ? Number(((txSucceededTotal / transactions.length) * 100).toFixed(1))
      : 0;

    // Critical alert threshold (<=5) matches catalog-service stock.low event; <=10 is watch list
    const lowStockProducts = products
      .filter((p) => p.stock <= 10)
      .sort((a, b) => a.stock - b.stock)
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        stock: p.stock,
        priceEtb: p.priceEtb,
        severity: p.stock <= 5 ? 'critical' : 'watch',
      }));
    const criticalLowStockCount = lowStockProducts.filter((p) => p.severity === 'critical').length;

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        from: query.from || 'All time',
        to: query.to || 'Today',
        status: query.status || 'all',
        category: categoryFilter || 'all',
      },
      kpis: {
        totalOrders: orders.length,
        activeOrders: activeOrders.length,
        cancelledOrders: orders.length - activeOrders.length,
        totalRevenueEtb,
        avgOrderValueEtb,
        totalUnitsSold,
        paymentAttempts: transactions.length,
        paymentRefundedCount: txRefundedTotal,
        paymentSuccessRatePct,
        lowStockCount: lowStockProducts.length,
        criticalLowStockCount,
      },
      salesByProduct: Array.from(byProductMap.values()).sort((a, b) => b.revenueEtb - a.revenueEtb),
      salesByCategory: Array.from(byCategoryMap.values()).sort((a, b) => b.revenueEtb - a.revenueEtb),
      salesByDay: Array.from(byDayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      ordersByStatus: Array.from(byStatusMap.entries()).map(([status, count]) => ({ status, count })),
      salesByProvider,
      lowStockProducts,
      orders: orders.map((o) => ({
        orderNumber: o.orderNumber,
        trackingCode: o.trackingCode,
        date: String(o.createdAt).slice(0, 10),
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        city: o.shippingCity,
        status: o.status,
        paymentProvider: o.paymentProvider || '-',
        itemCount: o.items.reduce((s, i) => s + Number(i.quantity || 0), 0),
        totalEtb: Number(o.totalEtb || 0),
      })),
    };
  }

  const router = createRouter();

  router.get('/reports/sales', async ({ headers, query, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const report = await buildSalesReport(query, correlationId);
    return { body: { report } };
  });

  router.get('/reports/export/pdf', async ({ headers, query, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const report = await buildSalesReport(query, correlationId);

    const subtitle = `Filters: From=${report.filters.from} | To=${report.filters.to} | Status=${report.filters.status} | Category=${report.filters.category}`;
    const pdfBuffer = generatePdfReport({
      title: 'AbyssiniaMart - Sales & Operations Report',
      subtitle,
      kpis: [
        { label: 'TOTAL REVENUE', value: `ETB ${report.kpis.totalRevenueEtb.toLocaleString()}`, color: '#10B981' },
        { label: 'ACTIVE ORDERS', value: String(report.kpis.activeOrders), color: '#3B82F6' },
        { label: 'AVG ORDER VALUE', value: `ETB ${report.kpis.avgOrderValueEtb.toLocaleString()}`, color: '#8B5CF6' },
        { label: 'PAYMENT SUCCESS', value: `${report.kpis.paymentSuccessRatePct}%`, color: '#F59E0B' },
      ],
      sections: [
        {
          heading: 'Top Products by Revenue',
          columns: [
            { key: 'name', label: 'Product Name', width: 4 },
            { key: 'category', label: 'Category', width: 2 },
            { key: 'unitsSold', label: 'Units', width: 1 },
            { key: 'revenueEtbFmt', label: 'Revenue (ETB)', width: 1.8 },
          ],
          rows: report.salesByProduct.slice(0, 12).map((p) => ({
            ...p,
            revenueEtbFmt: p.revenueEtb.toLocaleString(),
          })),
        },
        {
          heading: 'Payment Gateway Performance (Sandbox)',
          columns: [
            { key: 'provider', label: 'Provider', width: 2.5 },
            { key: 'total', label: 'Attempts', width: 1 },
            { key: 'succeeded', label: 'Succeeded', width: 1 },
            { key: 'failed', label: 'Failed', width: 1 },
            { key: 'successRateFmt', label: 'Success Rate', width: 1.3 },
            { key: 'volumeFmt', label: 'Volume (ETB)', width: 1.8 },
          ],
          rows: report.salesByProvider.map((p) => ({
            ...p,
            successRateFmt: `${p.successRatePct}%`,
            volumeFmt: p.volumeEtb.toLocaleString(),
          })),
        },
        {
          heading: 'Order Register',
          columns: [
            { key: 'orderNumber', label: 'Order #', width: 1.6 },
            { key: 'date', label: 'Date', width: 1.2 },
            { key: 'customerName', label: 'Customer', width: 2.1 },
            { key: 'city', label: 'City', width: 1.2 },
            { key: 'status', label: 'Status', width: 1.2 },
            { key: 'paymentProvider', label: 'Provider', width: 1.6 },
            { key: 'totalFmt', label: 'Total (ETB)', width: 1.4 },
          ],
          rows: report.orders.map((o) => ({
            ...o,
            totalFmt: o.totalEtb.toLocaleString(),
          })),
        },
      ],
    });

    return {
      status: 200,
      buffer: pdfBuffer,
      contentType: 'application/pdf',
      headers: {
        'Content-Disposition': `attachment; filename="abyssiniamart-sales-report-${new Date().toISOString().slice(0, 10)}.pdf"`,
      },
    };
  });

  router.get('/reports/export/excel', async ({ headers, query, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const report = await buildSalesReport(query, correlationId);

    const xlsxBuffer = generateXlsxWorkbook([
      {
        name: 'Summary KPIs',
        columns: [
          { key: 'metric', label: 'KPI Metric', width: 32 },
          { key: 'value', label: 'Value', width: 22 },
        ],
        rows: [
          { metric: 'Report Generated (UTC)', value: report.generatedAt },
          { metric: 'Filter: From Date', value: report.filters.from },
          { metric: 'Filter: To Date', value: report.filters.to },
          { metric: 'Filter: Order Status', value: report.filters.status },
          { metric: 'Filter: Category', value: report.filters.category },
          { metric: 'Total Orders', value: report.kpis.totalOrders },
          { metric: 'Active (Non-Cancelled) Orders', value: report.kpis.activeOrders },
          { metric: 'Cancelled Orders', value: report.kpis.cancelledOrders },
          { metric: 'Total Revenue (ETB)', value: report.kpis.totalRevenueEtb },
          { metric: 'Average Order Value (ETB)', value: report.kpis.avgOrderValueEtb },
          { metric: 'Total Units Sold', value: report.kpis.totalUnitsSold },
          { metric: 'Payment Success Rate (%)', value: report.kpis.paymentSuccessRatePct },
          { metric: 'Low Stock Products (<=10)', value: report.kpis.lowStockCount },
        ],
      },
      {
        name: 'Orders',
        columns: [
          { key: 'orderNumber', label: 'Order Number', width: 18 },
          { key: 'trackingCode', label: 'Tracking Code', width: 16 },
          { key: 'date', label: 'Order Date', width: 14 },
          { key: 'customerName', label: 'Customer Name', width: 24 },
          { key: 'customerEmail', label: 'Customer Email', width: 28 },
          { key: 'city', label: 'City', width: 16 },
          { key: 'status', label: 'Status', width: 14 },
          { key: 'paymentProvider', label: 'Payment Provider', width: 18 },
          { key: 'itemCount', label: 'Items', width: 10 },
          { key: 'totalEtb', label: 'Total (ETB)', width: 15, numFmt: 'currency' },
        ],
        rows: report.orders,
      },
      {
        name: 'Sales by Product',
        columns: [
          { key: 'productId', label: 'Product ID', width: 20 },
          { key: 'name', label: 'Product Name', width: 40 },
          { key: 'category', label: 'Category', width: 20 },
          { key: 'unitsSold', label: 'Units Sold', width: 14 },
          { key: 'revenueEtb', label: 'Revenue (ETB)', width: 18, numFmt: 'currency' },
        ],
        rows: report.salesByProduct,
      },
      {
        name: 'Daily Trend',
        columns: [
          { key: 'date', label: 'Date', width: 16 },
          { key: 'orders', label: 'Order Count', width: 14 },
          { key: 'revenueEtb', label: 'Revenue (ETB)', width: 18, numFmt: 'currency' },
        ],
        rows: report.salesByDay,
      },
      {
        name: 'Payment Providers',
        columns: [
          { key: 'provider', label: 'Provider', width: 22 },
          { key: 'total', label: 'Total Attempts', width: 16 },
          { key: 'succeeded', label: 'Succeeded', width: 14 },
          { key: 'failed', label: 'Failed', width: 12 },
          { key: 'successRatePct', label: 'Success Rate (%)', width: 18 },
          { key: 'volumeEtb', label: 'Volume (ETB)', width: 18, numFmt: 'currency' },
        ],
        rows: report.salesByProvider,
      },
    ]);

    return {
      status: 200,
      buffer: xlsxBuffer,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      headers: {
        'Content-Disposition': `attachment; filename="abyssiniamart-sales-report-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    };
  });

  router.get('/reports/export/csv', async ({ headers, query, correlationId }) => {
    if (!isInternalRequest(headers)) requireRole(headers, ['admin']);
    const report = await buildSalesReport(query, correlationId);
    const csvBuffer = generateCsv(
      [
        { key: 'orderNumber', label: 'order_number' },
        { key: 'trackingCode', label: 'tracking_code' },
        { key: 'date', label: 'date' },
        { key: 'customerName', label: 'customer_name' },
        { key: 'customerEmail', label: 'customer_email' },
        { key: 'city', label: 'city' },
        { key: 'status', label: 'status' },
        { key: 'paymentProvider', label: 'payment_provider' },
        { key: 'itemCount', label: 'item_count' },
        { key: 'totalEtb', label: 'total_etb' },
      ],
      report.orders
    );
    return {
      status: 200,
      buffer: csvBuffer,
      contentType: 'text/csv; charset=utf-8',
      headers: {
        'Content-Disposition': `attachment; filename="abyssiniamart-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    };
  });

  const server = createServiceServer({
    name: 'report-service',
    version: '1.0.0',
    router,
    logger,
    info: {
      role: 'Reusable Report Management & PDF/Excel/CSV Export Component',
      providedInterfaces: [
        'ISalesReport (GET /reports/sales)',
        'IPdfExport (GET /reports/export/pdf)',
        'IExcelExport (GET /reports/export/excel)',
        'ICsvExport (GET /reports/export/csv)',
      ],
      requiredInterfaces: [
        'IOrderQuery (order-service)',
        'IProductCatalog (catalog-service)',
        'IPaymentLedger (payment-adapter)',
      ],
      reusedLibraries: ['shared/pdf-writer.js (PDF 1.4)', 'shared/xlsx-writer.js (OOXML + node:zlib)'],
      contract: 'contracts/openapi.yaml#/paths/~1api~1reports~1sales',
    },
  });

  return { server, buildSalesReport };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.REPORT_PORT || process.env.PORT || 3007);
  const { server } = createReportApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[report-service] listening on http://localhost:${port}`);
  });
}
