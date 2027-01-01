import qrcode from 'qrcode-generator';
import type { EligibilityInput, EligibilityResponse, Language, Scheme } from './api';
import type { AdvT } from './i18n-advanced';

/** WhatsApp "share" link that lets the citizen pick any contact or group. */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Copy text with the async Clipboard API, falling back to a temporary textarea. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* permission denied or insecure context: try the legacy path */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Generates a self-contained SVG QR code (dark modules only) for any text/URL.
 * The text itself is never embedded in the markup, so no escaping is required.
 */
export function qrSvg(text: string, margin = 4): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const total = count + margin * 2;
  let d = '';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) d += `M${col + margin} ${row + margin}h1v1h-1z`;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">` +
    `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
    `<path d="${d}" fill="#0b1220"/>` +
    `</svg>`
  );
}

/** Short, WhatsApp-friendly summary of a scheme with the official portal link. */
export function buildSchemeShareText(scheme: Scheme, ta: AdvT): string {
  return [
    'SahayakAI 3D',
    scheme.name,
    scheme.tagline,
    '',
    `${ta('cmp.benefits')}: ${scheme.benefits}`,
    `${ta('cmp.documents')}: ${ta('share.docsCount', { count: scheme.documents.length })}`,
    `${ta('cmp.portal')}: ${scheme.url}`,
    '',
    ta('cmp.exportNote'),
  ].join('\n');
}

/** WhatsApp summary of the wizard results (eligible + likely schemes only). */
export function buildEligibilityShareText(result: EligibilityResponse, lang: Language, ta: AdvT): string {
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN';
  const date = new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const line = '-'.repeat(28);
  const parts: string[] = [
    `SahayakAI 3D | ${ta('share.eligTitle')}`,
    date,
    `${ta('el.sumEligible')}: ${result.counts.eligible} | ${ta('el.sumLikely')}: ${result.counts.likely} | ${ta('el.sumNot')}: ${result.counts.notEligible}`,
    line,
  ];
  const shown = result.results.filter((r) => r.status === 'eligible' || r.status === 'likely');
  shown.forEach((r) => {
    const tag = ta(r.status === 'eligible' ? 'el.eligible' : 'el.likely');
    parts.push(`[${tag}] ${r.name}`);
    if (r.topReason) parts.push(`  ${r.topReason}`);
    parts.push(`  ${ta('cmp.portal')}: ${r.url}`, '');
  });
  if (shown.length === 0) parts.push(ta('el.noMatch'), '');
  parts.push(line, ta('el.disclaimer'), ta('cmp.exportNote'));
  return parts.join('\n');
}

export type ProfileShape = Omit<EligibilityInput, 'language'>;

/** Profile equality ignoring the display language, used to detect unsaved edits. */
export function sameProfile(a: ProfileShape, b: ProfileShape): boolean {
  return (
    a.age === b.age &&
    a.gender === b.gender &&
    a.occupation === b.occupation &&
    a.annualIncome === b.annualIncome &&
    a.area === b.area &&
    a.hasAadhaar === b.hasAadhaar &&
    a.hasBankAccount === b.hasBankAccount &&
    a.epfoEsicMember === b.epfoEsicMember &&
    a.isTaxPayer === b.isTaxPayer &&
    a.hasPuccaHouse === b.hasPuccaHouse &&
    a.girlChildUnder10 === b.girlChildUnder10
  );
}
