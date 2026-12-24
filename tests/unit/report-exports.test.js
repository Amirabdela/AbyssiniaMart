import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePdfReport } from '../../shared/pdf-writer.js';
import { generateXlsxWorkbook } from '../../shared/xlsx-writer.js';
import { generateCsv } from '../../shared/csv-writer.js';

test('PDF 1.4 generator emits valid header, pages, xref, and EOF markers', () => {
  const buf = generatePdfReport({
    title: 'Unit Test Sales Report',
    subtitle: 'Automated test run',
    kpis: [{ label: 'REVENUE', value: 'ETB 12,500', color: '#10B981' }],
    sections: [
      {
        heading: 'Orders',
        columns: [
          { key: 'id', label: 'Order #', width: 2 },
          { key: 'total', label: 'Total', width: 1 },
        ],
        rows: Array.from({ length: 45 }, (_, i) => ({ id: `ABM-${i + 1}`, total: `ETB ${(i + 1) * 100}` })),
      },
    ],
  });
  const text = buf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.includes('/Type /Pages'));
  assert.ok(text.includes('xref'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  assert.ok(text.includes('Page 2 of '), 'Should paginate gracefully past 1 page');
});

test('XLSX generator emits valid OOXML ZIP archive header and sheets', () => {
  const buf = generateXlsxWorkbook([
    {
      name: 'Summary',
      columns: [
        { key: 'metric', label: 'Metric', width: 25 },
        { key: 'value', label: 'Value', width: 15, numFmt: 'currency' },
      ],
      rows: [{ metric: 'Total Sales', value: 15250.5 }],
    },
  ]);
  // ZIP magic bytes: PK\x03\x04
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
  assert.equal(buf[2], 0x03);
  assert.equal(buf[3], 0x04);
  assert.ok(buf.length > 500);
});

test('CSV exporter escapes quotes and commas per RFC 4180', () => {
  const buf = generateCsv(
    [{ key: 'name', label: 'Product' }, { key: 'price', label: 'Price' }],
    [{ name: 'Coffee, "Grade 1"', price: 1250 }]
  );
  const str = buf.toString('utf8');
  assert.ok(str.includes('"Coffee, ""Grade 1""",1250'));
});
