import { formatDateLong } from './utils';
import { translateHtml } from './i18n';

const PRINT_CSS = `
  @page { size: Letter; margin: 14mm 15mm 16mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111; font-size: 10pt; line-height: 1.45; }
  .brandbar { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; border-bottom: 1.5px solid #111; padding-bottom: 7px; margin-bottom: 16px; }
  .brand { font-size: 8pt; letter-spacing: .18em; text-transform: uppercase; font-weight: 700; }
  .brand small { display: block; font-weight: 400; letter-spacing: .06em; color: #555; margin-top: 3px; text-transform: none; font-size: 7.5pt; }
  .stamp { text-align: right; font-size: 7.5pt; letter-spacing: .06em; color: #555; text-transform: uppercase; }
  h1 { font-size: 16pt; margin: 0 0 3px; letter-spacing: -.02em; }
  h2 { font-size: 11.5pt; margin: 18px 0 6px; }
  .sub { font-size: 8.5pt; color: #555; margin-bottom: 14px; }
  .rule { border-top: 1px solid #bbb; margin: 14px 0; }
  .letter-text { white-space: pre-wrap; font-family: Georgia, "Times New Roman", serif; font-size: 10.5pt; line-height: 1.6; }
  .letter-text .placeholder { text-decoration: underline; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; }
  th, td { border: 1px solid #888; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #eee; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
  td { height: 25px; font-size: 8.5pt; }
  td.lbl { background: #f7f7f7; width: 18%; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .04em; color: #444; }
  .line { border-bottom: 1px solid #777; min-height: 22px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .cols-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
  .box { border: 1px solid #888; padding: 6px 8px; min-height: 46px; }
  .caption { font-size: 7.5pt; text-transform: uppercase; letter-spacing: .05em; color: #555; margin-bottom: 3px; }
  .note { font-size: 8pt; color: #444; line-height: 1.5; }
  .page-break { page-break-before: always; }
  .checkbox { display: inline-block; width: 9px; height: 9px; border: 1px solid #333; margin-right: 5px; vertical-align: -1px; }
  .footer { margin-top: 24px; border-top: 1px solid #ccc; padding-top: 6px; font-size: 7pt; color: #666; display: flex; justify-content: space-between; gap: 20px; }
  .rows { display: flex; flex-direction: column; gap: 13px; }
  .sig { margin-top: 22px; display: grid; grid-template-columns: 1fr 1fr; gap: 30px; font-size: 8pt; color: #555; }
  .sig div { border-top: 1px solid #333; padding-top: 4px; }
  .banner { border: 1px solid #111; padding: 7px 9px; font-size: 8pt; margin: 10px 0 14px; }
  .stamp-big { border: 2px solid #111; padding: 6px 10px; font-size: 10pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; display: inline-block; }
`;

function shell(title: string, body: string): string {
  const safeTitle = htmlEscape(title);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title>
  <style>${PRINT_CSS}</style></head><body>
    <div class="brandbar">
      <div class="brand">Beacon · downtime record<small>Generated locally on ${formatDateLong(new Date())} · verify before filing</small></div>
      <div class="stamp">No network required<br>${safeTitle}</div>
    </div>
    ${body}
    <div class="footer"><span>Beacon — clinic ransomware response. Draft document.</span><span>Page 1</span></div>
  </body></html>`;
}

function printWithIframe(html: string): void {
  const translated = translateHtml(html);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('title', 'Print document');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  // The print document needs same-origin access for document.write and
  // allow-modals for the print dialog. Scripts stay disabled, so HTML that
  // reaches the builder by mistake still cannot run.
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    throw new Error('Printing is unavailable in this browser.');
  }
  win.document.open();
  win.document.write(translated);
  win.document.close();
  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  }, 320);
}

export function printTextDocument(title: string, text: string, subtitle?: string): void {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  printWithIframe(
    shell(
      title,
      `${subtitle ? `<p class="sub">${htmlEscape(subtitle)}</p>` : ''}<div class="letter-text">${escaped}</div>`,
    ),
  );
}

export function printHtmlDocument(title: string, html: string): void {
  printWithIframe(shell(title, html));
}

export function htmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
