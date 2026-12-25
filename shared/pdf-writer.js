/**
 * Zero-dependency standards-compliant PDF 1.4 Report Generator.
 * Produces clean A4 landscape business reports with:
 *  - Branded header banner & filter subtitle
 *  - KPI summary cards row
 *  - Multi-page styled data tables with alternating row shading & truncation safety
 *  - Page footers ("Page X of Y") and generation timestamp
 * Uses PDF Base-14 fonts (Helvetica, Helvetica-Bold) so no font embedding is needed.
 */

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/[\u00B7\u2022]/g, '-') // middle dot / bullet -> ASCII hyphen
    .replace(/[\u2013\u2014]/g, '-') // en/em dash
    .replace(/[\u2018\u2019]/g, "'") // smart single quotes
    .replace(/[\u201C\u201D]/g, '"') // smart double quotes
    .replace(/\u2026/g, '...')       // ellipsis
    .replace(/\u2192/g, '->')        // right arrow
    .replace(/[^\x20-\x7E]/g, '?')   // Base-14 WinAnsi safe ASCII subset
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function rgb(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function truncateToWidth(text, maxChars) {
  const s = String(text ?? '');
  if (s.length <= maxChars) return s;
  return s.slice(0, Math.max(0, maxChars - 3)) + '...';
}

export function generatePdfReport({
  title = 'AbyssiniaMart Sales Report',
  subtitle = '',
  kpis = [],
  sections = [],
  footerText = 'AbyssiniaMart E-Commerce Platform · SWEG5107 Group 5 (Synthetic Data Only)',
}) {
  // A4 Landscape: 842 x 595 pt
  const pageW = 842;
  const pageH = 595;
  const marginX = 36;
  const contentW = pageW - marginX * 2;
  const pages = [];

  let current = [];
  let y = pageH - 36;

  function startPage(isFirst = false) {
    if (current.length > 0) pages.push(current);
    current = [];

    if (isFirst) {
      // Top brand header bar
      current.push(`${rgb('#1E293B')} rg 0 ${pageH - 72} ${pageW} 72 re f`);
      current.push(`${rgb('#10B981')} rg 0 ${pageH - 76} ${pageW} 4 re f`);
      current.push('BT');
      current.push(`/F2 18 Tf ${rgb('#FFFFFF')} rg ${marginX} ${pageH - 38} Td (${escapePdfText(title)}) Tj`);
      current.push('ET');
      if (subtitle) {
        current.push('BT');
        current.push(`/F1 9.5 Tf ${rgb('#CBD5E1')} rg ${marginX} ${pageH - 57} Td (${escapePdfText(subtitle)}) Tj`);
        current.push('ET');
      }
      current.push('BT');
      current.push(
        `/F1 8.5 Tf ${rgb('#94A3B8')} rg ${pageW - 210} ${pageH - 36} Td (Generated: ${escapePdfText(
          new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
        )}) Tj`
      );
      current.push('ET');
      y = pageH - 96;
    } else {
      // Compact continuation header
      current.push(`${rgb('#1E293B')} rg 0 ${pageH - 34} ${pageW} 34 re f`);
      current.push(`${rgb('#10B981')} rg 0 ${pageH - 36} ${pageW} 2 re f`);
      current.push('BT');
      current.push(`/F2 11 Tf ${rgb('#FFFFFF')} rg ${marginX} ${pageH - 22} Td (${escapePdfText(title)} - continued) Tj`);
      current.push('ET');
      y = pageH - 56;
    }
  }

  function ensureSpace(heightNeeded) {
    if (y - heightNeeded < 42) {
      startPage(false);
    }
  }

  startPage(true);

  // KPI cards row
  if (kpis.length > 0) {
    const gap = 10;
    const cardW = (contentW - gap * (kpis.length - 1)) / kpis.length;
    const cardH = 54;
    kpis.forEach((kpi, idx) => {
      const x = marginX + idx * (cardW + gap);
      current.push(`${rgb('#F8FAFC')} rg ${x.toFixed(2)} ${(y - cardH).toFixed(2)} ${cardW.toFixed(2)} ${cardH} re f`);
      current.push(`${rgb('#CBD5E1')} RG 0.7 w ${x.toFixed(2)} ${(y - cardH).toFixed(2)} ${cardW.toFixed(2)} ${cardH} re S`);
      current.push(`${rgb(kpi.color || '#10B981')} rg ${x.toFixed(2)} ${(y - cardH).toFixed(2)} 4 ${cardH} re f`);
      current.push('BT');
      current.push(`/F1 8 Tf ${rgb('#64748B')} rg ${(x + 12).toFixed(2)} ${(y - 18).toFixed(2)} Td (${escapePdfText(kpi.label)}) Tj`);
      current.push('ET');
      current.push('BT');
      current.push(`/F2 14 Tf ${rgb('#0F172A')} rg ${(x + 12).toFixed(2)} ${(y - 40).toFixed(2)} Td (${escapePdfText(kpi.value)}) Tj`);
      current.push('ET');
    });
    y -= cardH + 22;
  }

  // Table sections
  for (const section of sections) {
    ensureSpace(58);
    current.push('BT');
    current.push(`/F2 12 Tf ${rgb('#0F172A')} rg ${marginX} ${y - 4} Td (${escapePdfText(section.heading)}) Tj`);
    current.push('ET');
    y -= 14;
    current.push(`${rgb('#10B981')} rg ${marginX} ${y - 2} 48 2 re f`);
    y -= 12;

    const cols = section.columns || [];
    const totalRatio = cols.reduce((acc, c) => acc + (c.width || 1), 0) || 1;
    const colWidths = cols.map((c) => ((c.width || 1) / totalRatio) * contentW);

    function drawTableHeader() {
      const h = 22;
      current.push(`${rgb('#1E293B')} rg ${marginX} ${y - h} ${contentW} ${h} re f`);
      let cx = marginX;
      cols.forEach((col, i) => {
        current.push('BT');
        current.push(`/F2 8.5 Tf ${rgb('#FFFFFF')} rg ${(cx + 6).toFixed(2)} ${(y - 14.5).toFixed(2)} Td (${escapePdfText(col.label)}) Tj`);
        current.push('ET');
        cx += colWidths[i];
      });
      y -= h;
    }

    drawTableHeader();

    const rows = section.rows || [];
    if (rows.length === 0) {
      const h = 22;
      current.push(`${rgb('#F8FAFC')} rg ${marginX} ${y - h} ${contentW} ${h} re f`);
      current.push('BT');
      current.push(`/F1 8.5 Tf ${rgb('#64748B')} rg ${marginX + 8} ${y - 14} Td (No records matched the selected filters.) Tj`);
      current.push('ET');
      y -= h + 16;
      continue;
    }

    rows.forEach((row, rIdx) => {
      const rowH = 19;
      if (y - rowH < 42) {
        startPage(false);
        drawTableHeader();
      }
      if (rIdx % 2 === 1) {
        current.push(`${rgb('#F1F5F9')} rg ${marginX} ${y - rowH} ${contentW} ${rowH} re f`);
      }
      current.push(`${rgb('#E2E8F0')} RG 0.4 w ${marginX} ${y - rowH} m ${marginX + contentW} ${y - rowH} l S`);
      let cx = marginX;
      cols.forEach((col, i) => {
        const val = row[col.key] ?? '';
        const maxChars = Math.max(6, Math.floor((colWidths[i] - 10) / 4.4));
        const text = truncateToWidth(val, maxChars);
        current.push('BT');
        current.push(`/F1 8 Tf ${rgb('#1E293B')} rg ${(cx + 6).toFixed(2)} ${(y - 12.5).toFixed(2)} Td (${escapePdfText(text)}) Tj`);
        current.push('ET');
        cx += colWidths[i];
      });
      y -= rowH;
    });

    y -= 20;
  }

  if (current.length > 0) pages.push(current);

  // Add page footers
  const totalPages = pages.length;
  pages.forEach((cmds, idx) => {
    cmds.push(`${rgb('#CBD5E1')} RG 0.5 w ${marginX} 30 m ${pageW - marginX} 30 l S`);
    cmds.push('BT');
    cmds.push(`/F1 7.5 Tf ${rgb('#64748B')} rg ${marginX} 18 Td (${escapePdfText(footerText)}) Tj`);
    cmds.push('ET');
    cmds.push('BT');
    cmds.push(`/F1 7.5 Tf ${rgb('#475569')} rg ${pageW - marginX - 58} 18 Td (Page ${idx + 1} of ${totalPages}) Tj`);
    cmds.push('ET');
  });

  // Assemble PDF objects
  const objects = [];
  const addObj = (content) => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const cmds of pages) {
    const stream = cmds.join('\n');
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, 'binary'));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'binary');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'binary');
}
