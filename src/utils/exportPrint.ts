import { toPersianDigits } from '../utils';
import { formatJalaliShort } from './financeEngine';
import { formatPalmerPrintHtml, formatPalmerUnicode } from './palmer';

/**
 * Escapes and neutralizes CSV formula injection (OWASP) while preserving UTF-8 Persian text.
 */
export function sanitizeCsvCell(val: string | number): string {
  const raw = String(val ?? '');
  const neutralized = typeof val === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Downloads a UTF-8 BOM CSV file that opens cleanly with Persian text in Excel.
 */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csvContent =
    '\uFEFF' +
    [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.map(sanitizeCsvCell).join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonFile(filename: string, jsonText: string) {
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Formats an Iranian mobile number (e.g. 0912...) to international 98912... for wa.me links.
 */
export function toWhatsAppHref(mobile: string | undefined, message: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  const intl = digits.startsWith('0') ? `98${digits.slice(1)}` : digits.startsWith('98') ? digits : `98${digits}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function toSmsHref(mobile: string | undefined, message: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  return `sms:${digits}?body=${encodeURIComponent(message)}`;
}

const escapeHtml = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function printHtmlViaHiddenIframe(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }, 200);
  }
}

/**
 * Prints a clean Persian clinic receipt or prescription inside a hidden iframe (avoids window.open popup blocks).
 */
export function printClinicDocument(params: {
  title: string;
  subtitle?: string;
  patientName: string;
  fileNumber: string;
  mobile?: string;
  dateIso?: string;
  lines: { label: string; value: string; toothCode?: string }[];
  footerNote?: string;
  signatureDataUrl?: string;
}) {
  const dateStr = formatJalaliShort(params.dateIso || new Date().toISOString());
  const safeSignature =
    params.signatureDataUrl && params.signatureDataUrl.startsWith('data:image/')
      ? params.signatureDataUrl
      : undefined;

  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: Tahoma, Vazirmatn, sans-serif; color: #0f172a; padding: 24px; max-width: 720px; margin: 0 auto; }
    .header { border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; }
    .brand { font-size: 20px; font-weight: 800; color: #0f766e; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; padding: 12px; border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: right; font-size: 13px; }
    th { background: #f1f5f9; font-weight: 700; }
    .sig-box { margin-top: 20px; padding: 12px; border: 1px dashed #cbd5e1; border-radius: 10px; text-align: center; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">کلینیک دندانپزشکی مینادنتال</div>
      <div style="font-size: 13px; margin-top: 4px;">${escapeHtml(params.title)}</div>
      ${params.subtitle ? `<div style="font-size: 11px; color: #64748b;">${escapeHtml(params.subtitle)}</div>` : ''}
    </div>
    <div style="font-size: 12px;">تاریخ: ${escapeHtml(dateStr)}</div>
  </div>
  <div class="meta">
    <div><strong>نام بیمار:</strong> ${escapeHtml(params.patientName)}</div>
    <div><strong>شماره پرونده:</strong> ${escapeHtml(toPersianDigits(params.fileNumber))}</div>
    ${params.mobile ? `<div><strong>شماره تماس:</strong> ${escapeHtml(toPersianDigits(params.mobile))}</div>` : ''}
  </div>
  <table>
    <thead><tr><th>شرح</th><th>جزئیات / مبلغ</th></tr></thead>
    <tbody>
      ${params.lines
        .map(
          (l) =>
            `<tr><td>${escapeHtml(l.label)}</td><td style="font-weight:700;">${
              l.toothCode ? `${formatPalmerPrintHtml(l.toothCode)} ` : ''
            }${escapeHtml(l.value)}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  ${
    safeSignature
      ? `<div class="sig-box"><div style="font-size:11px;color:#475569;margin-bottom:6px;">امضای دیجیتال بیمار / ولی قانونی</div><img src="${escapeHtml(
          safeSignature
        )}" alt="امضای بیمار" style="max-height:72px;margin:0 auto;" /></div>`
      : ''
  }
  <div class="footer">
    <span>${escapeHtml(params.footerNote || 'مهر و امضای کلینیک دندانپزشکی مینادنتال')}</span>
    <span>مینادنتال — مدیریت هوشمند مطب</span>
  </div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}

export { formatPalmerUnicode };

export interface OfficialReportSection {
  heading: string;
  columns: string[];
  rows: (string | number)[][];
  emptyText?: string;
}

export interface OfficialReportParams {
  title: string;
  subtitle?: string;
  periodLabel?: string;
  referenceCode?: string;
  dateIso?: string;
  summaryItems: { label: string; value: string; accent?: 'teal' | 'emerald' | 'rose' | 'amber' | 'slate' }[];
  sections: OfficialReportSection[];
  footerNote?: string;
  leftSignatureLabel?: string;
  rightSignatureLabel?: string;
}

/**
 * Pure, XSS-safe HTML builder for official clinic financial and doctor-share settlement reports.
 */
export function buildOfficialClinicReportHtml(params: OfficialReportParams): string {
  const dateStr = formatJalaliShort(params.dateIso || new Date().toISOString());

  const accentBorder: Record<string, string> = {
    teal: '#0d9488',
    emerald: '#059669',
    rose: '#e11d48',
    amber: '#d97706',
    slate: '#334155',
  };

  const summaryHtml = params.summaryItems
    .map(
      (item) => `<div class="kpi" style="border-top: 3px solid ${accentBorder[item.accent || 'teal'] || '#0d9488'};">
        <div class="kpi-label">${escapeHtml(item.label)}</div>
        <div class="kpi-value">${escapeHtml(item.value)}</div>
      </div>`
    )
    .join('');

  const sectionsHtml = params.sections
    .map((sec) => {
      const rowsHtml =
        sec.rows.length === 0
          ? `<tr><td colspan="${Math.max(1, sec.columns.length)}" style="text-align:center;color:#64748b;padding:14px;">${escapeHtml(
              sec.emptyText || 'موردی در این دوره ثبت نشده است.'
            )}</td></tr>`
          : sec.rows
              .map(
                (r) =>
                  `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
              )
              .join('');

      return `<section class="report-section">
        <h2>${escapeHtml(sec.heading)}</h2>
        <table>
          <thead><tr>${sec.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Tahoma, Vazirmatn, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 16px; font-size: 12px; line-height: 1.6; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 18px; font-weight: 800; color: #0f766e; }
    .title { font-size: 15px; font-weight: 700; margin-top: 4px; color: #0f172a; }
    .subtitle { font-size: 11px; color: #475569; margin-top: 2px; }
    .meta { text-align: left; font-size: 11px; color: #334155; }
    .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    .kpi-label { font-size: 10px; color: #475569; font-weight: 700; }
    .kpi-value { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    .report-section { margin-bottom: 18px; page-break-inside: avoid; }
    h2 { font-size: 13px; font-weight: 800; color: #0f766e; margin: 0 0 8px 0; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; text-align: right; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    tbody tr:nth-child(even) { background: #fcfcfd; }
    .signatures { margin-top: 30px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; page-break-inside: avoid; }
    .sig-box { border-top: 1px dashed #94a3b8; padding-top: 8px; text-align: center; font-size: 11px; color: #475569; min-height: 52px; }
    .footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">کلینیک دندانپزشکی مینادنتال</div>
      <div class="title">${escapeHtml(params.title)}</div>
      ${params.subtitle ? `<div class="subtitle">${escapeHtml(params.subtitle)}</div>` : ''}
    </div>
    <div class="meta">
      <div><strong>تاریخ چاپ:</strong> ${escapeHtml(dateStr)}</div>
      ${params.periodLabel ? `<div><strong>بازه گزارش:</strong> ${escapeHtml(params.periodLabel)}</div>` : ''}
      ${params.referenceCode ? `<div dir="ltr"><strong>Ref:</strong> ${escapeHtml(params.referenceCode)}</div>` : ''}
    </div>
  </div>
  <div class="kpi-grid">${summaryHtml}</div>
  ${sectionsHtml}
  <div class="signatures">
    <div class="sig-box">${escapeHtml(params.rightSignatureLabel || 'تأیید و امضای مدیر کلینیک')}</div>
    <div class="sig-box">${escapeHtml(params.leftSignatureLabel || 'تأیید و امضای واحد مالی / پزشک')}</div>
  </div>
  <div class="footer">
    <span>${escapeHtml(params.footerNote || 'گزارش رسمی تولیدشده از سامانه یکپارچه مدیریت کلینیک مینادنتال')}</span>
    <span>مبنای مالی: ریال/تومان بر اساس داده‌های ثبت‌شده کلینیک</span>
  </div>
</body>
</html>`;
}

export function printOfficialClinicReport(params: OfficialReportParams) {
  const html = buildOfficialClinicReportHtml(params);
  printHtmlViaHiddenIframe(html);
}
