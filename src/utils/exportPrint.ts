import { toPersianDigits } from '../utils';
import { formatJalaliShort } from './financeEngine';

/**
 * Downloads a UTF-8 BOM CSV file that opens cleanly with Persian text in Excel.
 */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');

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
  lines: { label: string; value: string }[];
  footerNote?: string;
}) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const safeText = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const dateStr = formatJalaliShort(params.dateIso || new Date().toISOString());

  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${safeText(params.title)}</title>
  <style>
    body { font-family: Tahoma, Vazirmatn, sans-serif; color: #0f172a; padding: 24px; max-width: 720px; margin: 0 auto; }
    .header { border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; }
    .brand { font-size: 20px; font-weight: 800; color: #0f766e; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; padding: 12px; border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: right; font-size: 13px; }
    th { background: #f1f5f9; font-weight: 700; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">کلینیک دندانپزشکی مینادنتال</div>
      <div style="font-size: 13px; margin-top: 4px;">${safeText(params.title)}</div>
      ${params.subtitle ? `<div style="font-size: 11px; color: #64748b;">${safeText(params.subtitle)}</div>` : ''}
    </div>
    <div style="font-size: 12px;">تاریخ: ${safeText(dateStr)}</div>
  </div>
  <div class="meta">
    <div><strong>نام بیمار:</strong> ${safeText(params.patientName)}</div>
    <div><strong>شماره پرونده:</strong> ${safeText(toPersianDigits(params.fileNumber))}</div>
    ${params.mobile ? `<div><strong>شماره تماس:</strong> ${safeText(toPersianDigits(params.mobile))}</div>` : ''}
  </div>
  <table>
    <thead><tr><th>شرح</th><th>جزئیات / مبلغ</th></tr></thead>
    <tbody>
      ${params.lines
        .map(
          (l) => `<tr><td>${safeText(l.label)}</td><td style="font-weight:700;">${safeText(l.value)}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  <div class="footer">
    <span>${safeText(params.footerNote || 'مهر و امضای کلینیک دندانپزشکی مینادنتال')}</span>
    <span>مینادنتال — مدیریت هوشمند مطب</span>
  </div>
</body>
</html>`;

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1500);
    }, 200);
  }
}
