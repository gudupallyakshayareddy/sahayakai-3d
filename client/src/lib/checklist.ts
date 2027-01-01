import { APPLICATION_STATUSES, type Language, type Scheme, type TrackedApplication } from './api';
import { CATEGORIES } from './constants';
import type { TFunction } from './i18n';
import type { AdvKey, AdvT } from './i18n-advanced';

export function downloadTextFile(filename: string, text: string, withBom = true) {
  const blob = new Blob([withBom ? '\uFEFF' + text : text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadHtmlFile(filename: string, html: string) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function locale(lang: Language): string {
  return lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN';
}

function catLabel(category: string, t: TFunction): string {
  const key = CATEGORIES.find((c) => c.id === category)?.labelKey;
  return key ? t(key) : category;
}

/** Plain-text checklist for comparing the selected schemes (opens in Notepad, Word, etc.). */
export function buildCompareChecklist(schemes: Scheme[], ta: AdvT, t: TFunction, lang: Language): string {
  const line = '='.repeat(64);
  const date = new Date().toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' });
  const parts: string[] = [`SAHAYAKAI 3D  |  ${ta('cmp.exportTitle').toUpperCase()}`, date, line, ''];

  schemes.forEach((s, idx) => {
    parts.push(
      `${idx + 1}. ${s.name}`,
      `   ${s.tagline}`,
      `   ${catLabel(s.category, t)}  |  ${ta('cmp.reviewed')}: ${s.lastReviewed}`,
      `   ${ta('cmp.portal')}: ${s.url}`,
      '',
      ta('cmp.benefits').toUpperCase(),
      `   ${s.benefits}`,
      '',
      ta('cmp.eligibility').toUpperCase(),
      ...s.eligibility.map((e, i) => `   [ ] ${i + 1}. ${e}`),
      '',
      ta('cmp.documents').toUpperCase(),
      ...s.documents.map((d) => `   [ ] ${d}`),
      '',
      ta('cmp.steps').toUpperCase(),
      ...s.steps.map((st, i) => `   ${i + 1}. ${st}`),
      '',
      line,
      ''
    );
  });

  parts.push(ta('cmp.exportNote'));
  return parts.join('\r\n');
}

/**
 * Plain-text summary of the citizen's personal application tracker.
 * Clearly marked as a personal checklist — never an official government document.
 */
export function buildApplicationsSummary(
  applications: TrackedApplication[],
  schemes: Scheme[],
  ta: AdvT,
  lang: Language
): string {
  const line = '='.repeat(64);
  const date = new Date().toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' });
  const parts: string[] = [
    `SAHAYAKAI 3D  |  ${ta('app.exportTitle').toUpperCase()}`,
    date,
    line,
    ta('app.notOfficial'),
    '',
  ];

  const counts: Record<string, number> = {};
  applications.forEach((a) => {
    counts[a.status] = (counts[a.status] || 0) + 1;
  });
  parts.push(
    `${ta('app.all')}: ${applications.length}  |  ` +
      APPLICATION_STATUSES.map((st) => `${ta(`app.status.${st}` as AdvKey)}: ${counts[st] || 0}`).join('  |  '),
    line,
    ''
  );

  applications.forEach((a, idx) => {
    const scheme = schemes.find((s) => s.id === a.schemeId);
    const docs = scheme?.documents || [];
    const done = new Set(a.docsDone);
    const doneCount = docs.reduce((n, _, i) => n + (done.has(i) ? 1 : 0), 0);
    parts.push(`${idx + 1}. ${scheme?.name || a.schemeId}`);
    parts.push(`   ${ta('app.statusLabel')}: ${ta(`app.status.${a.status}` as AdvKey)}`);
    parts.push(`   ${ta(`app.next.${a.status}` as AdvKey)}`);
    if (docs.length) {
      parts.push(`   ${ta('app.docsProgress', { done: doneCount, total: docs.length })}`);
      docs.forEach((d, i) => parts.push(`     [${done.has(i) ? 'x' : ' '}] ${d}`));
    }
    if (a.applicationNumber) parts.push(`   ${ta('app.appNumber')}: ${a.applicationNumber}`);
    if (a.appliedOn) parts.push(`   ${ta('app.appliedOn')}: ${a.appliedOn}`);
    if (a.reminderOn) parts.push(`   ${ta('app.reminderOn')}: ${a.reminderOn}`);
    if (a.notes) parts.push(`   ${ta('app.notes')}: ${a.notes.replace(/\r?\n/g, '\n     ')}`);
    if (scheme?.url) parts.push(`   ${ta('app.openPortal')}: ${scheme.url}`);
    parts.push('');
  });

  parts.push(line, ta('app.notOfficial'), ta('app.exportNote'));
  return parts.join('\r\n');
}

/** Self-contained, print-optimised HTML checklist. Opens the browser print / "Save as PDF" dialog. */
export function buildComparePrintHtml(schemes: Scheme[], ta: AdvT, t: TFunction, lang: Language): string {
  const date = new Date().toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' });
  const langAttr = lang === 'hi' ? 'hi' : lang === 'te' ? 'te' : 'en';

  const sections = schemes
    .map((s, idx) => {
      const color = escapeHtml(s.color || '#0f766e');
      const eligibility = s.eligibility.map((e) => `<li>${escapeHtml(e)}</li>`).join('');
      const documents = s.documents.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
      const steps = s.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join('');
      return `
    <section class="scheme">
      <div class="scheme-head" style="border-left-color:${color}">
        <span class="num">${idx + 1}</span>
        <div>
          <h2>${escapeHtml(s.name)}</h2>
          <p class="tagline">${escapeHtml(s.tagline)}</p>
        </div>
      </div>
      <p class="meta"><strong>${escapeHtml(catLabel(s.category, t))}</strong> &nbsp;·&nbsp; ${escapeHtml(ta('cmp.portal'))}: <a href="${escapeHtml(s.url)}">${escapeHtml(s.url.replace(/^https?:\/\//, ''))}</a> &nbsp;·&nbsp; ${escapeHtml(ta('cmp.reviewed'))}: ${escapeHtml(s.lastReviewed)}</p>
      <h3>${escapeHtml(ta('cmp.benefits'))}</h3>
      <p>${escapeHtml(s.benefits)}</p>
      <div class="cols">
        <div>
          <h3>${escapeHtml(ta('cmp.eligibility'))}</h3>
          <ul class="checks">${eligibility}</ul>
        </div>
        <div>
          <h3>${escapeHtml(ta('cmp.documents'))}</h3>
          <ul class="checks">${documents}</ul>
        </div>
      </div>
      <h3>${escapeHtml(ta('cmp.steps'))}</h3>
      <ol class="steps">${steps}</ol>
    </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${langAttr}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(ta('cmp.exportTitle'))} — SahayakAI 3D</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 32px 36px; font-family: "Segoe UI", system-ui, -apple-system, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", Arial, sans-serif; color: #111827; background: #ffffff; font-size: 13.5px; line-height: 1.55; }
  header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; border-bottom: 3px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; }
  .brand { font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #0f766e; margin: 0 0 4px; }
  h1 { font-size: 23px; margin: 0; letter-spacing: -0.02em; }
  .date { font-size: 12px; color: #4b5563; white-space: nowrap; }
  .scheme { border: 1px solid #d1d5db; border-radius: 12px; padding: 18px 20px 16px; margin-bottom: 18px; break-inside: avoid; page-break-inside: avoid; }
  .scheme-head { display: flex; gap: 12px; align-items: flex-start; border-left: 5px solid #0f766e; padding-left: 12px; margin-bottom: 8px; }
  .num { flex: none; width: 28px; height: 28px; border-radius: 50%; background: #0f766e; color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; }
  h2 { font-size: 17px; margin: 0 0 2px; }
  .tagline { margin: 0; color: #374151; font-size: 13px; }
  .meta { margin: 0 0 12px; font-size: 12px; color: #374151; }
  .meta a { color: #0f766e; text-decoration: none; }
  h3 { font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; color: #0f766e; margin: 13px 0 5px; }
  p { margin: 0; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  ul, ol { margin: 0; padding: 0; list-style: none; }
  ul.checks li { position: relative; padding-left: 22px; margin-bottom: 4px; }
  ul.checks li::before { content: ""; position: absolute; left: 0; top: 2px; width: 12px; height: 12px; border: 1.5px solid #111827; border-radius: 3px; }
  ol.steps { counter-reset: step; }
  ol.steps li { position: relative; padding-left: 24px; margin-bottom: 4px; counter-increment: step; }
  ol.steps li::before { content: counter(step); position: absolute; left: 0; top: 0; width: 17px; height: 17px; border-radius: 50%; background: #e5e7eb; font-size: 10.5px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #d1d5db; font-size: 11.5px; color: #4b5563; }
  .hint { margin-top: 6px; font-size: 11px; color: #6b7280; }
  @media print {
    @page { size: A4; margin: 14mm 13mm; }
    body { padding: 0; font-size: 11.5pt; }
    .no-print { display: none; }
    .scheme { border-color: #9ca3af; }
  }
  @media (max-width: 640px) { .cols { grid-template-columns: 1fr; gap: 0; } }
</style>
</head>
<body>
  <header>
    <div>
      <p class="brand">SahayakAI 3D</p>
      <h1>${escapeHtml(ta('cmp.exportTitle'))}</h1>
    </div>
    <span class="date">${escapeHtml(date)}</span>
  </header>
  ${sections}
  <footer>
    <div>${escapeHtml(ta('cmp.exportNote'))}</div>
    <div class="hint no-print">${escapeHtml(ta('cmp.printHint'))}</div>
  </footer>
  <script>window.addEventListener('load', function () { setTimeout(function () { try { window.focus(); window.print(); } catch (e) {} }, 350); });</script>
</body>
</html>`;
}
