import { useEffect, useRef, type MouseEvent } from 'react';
import { Download, ExternalLink, Info, MessageCircle, Printer, Scale, X } from 'lucide-react';
import type { Language, Scheme } from '../lib/api';
import { CATEGORIES, categoryColor } from '../lib/constants';
import type { TFunction } from '../lib/i18n';
import type { AdvT } from '../lib/i18n-advanced';
import {
  buildCompareChecklist,
  buildComparePrintHtml,
  downloadHtmlFile,
  downloadTextFile,
} from '../lib/checklist';
import { useToast } from '../context/ToastContext';

interface Props {
  schemes: Scheme[];
  lang: Language;
  t: TFunction;
  ta: AdvT;
  onClose: () => void;
  onRemove: (id: string) => void;
  onAsk: (scheme: Scheme) => void;
}

export default function CompareModal({ schemes, lang, t, ta, onClose, onRemove, onAsk }: Props) {
  const { toast } = useToast();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const catLabel = (category: string) => {
    const key = CATEGORIES.find((c) => c.id === category)?.labelKey;
    return key ? t(key) : category;
  };

  const onBackdrop = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const download = () => {
    downloadTextFile('sahayak-compare-checklist.txt', buildCompareChecklist(schemes, ta, t, lang));
    toast(ta('cmp.downloaded'), 'success');
  };

  const print = () => {
    const html = buildComparePrintHtml(schemes, ta, t, lang);
    const w = window.open('', '_blank');
    if (!w) {
      // Pop-up blocked: export the same printable document as a file instead.
      downloadHtmlFile('sahayak-compare-checklist.html', html);
      toast(ta('cmp.printBlocked'), 'info');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    try {
      w.focus();
    } catch {
      /* noop */
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop} role="presentation">
      <div className="modal compare-modal" role="dialog" aria-modal="true" aria-labelledby="compare-modal-title">
        <div className="compare-head">
          <div>
            <span className="eyebrow">
              <Scale size={13} /> {ta('cmp.compare')}
            </span>
            <h2 id="compare-modal-title">{ta('cmp.title')}</h2>
            <p>{ta('cmp.sub')}</p>
          </div>
          <button ref={closeRef} type="button" className="icon-btn compare-close" onClick={onClose} aria-label={ta('cmp.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="compare-scroll">
          <div className="compare-grid" style={{ ['--cols' as string]: schemes.length }}>
            <div className="compare-cell compare-label compare-corner">{ta('cmp.scheme')}</div>
            {schemes.map((s) => {
              const color = s.color || categoryColor(s.category);
              return (
                <div className="compare-cell compare-scheme-head" key={`h-${s.id}`} style={{ ['--cat' as string]: color }}>
                  <span className="compare-bar" aria-hidden="true" />
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm compare-remove"
                    onClick={() => onRemove(s.id)}
                    aria-label={`${ta('cmp.remove')}: ${s.shortName}`}
                    title={ta('cmp.remove')}
                  >
                    <X size={14} />
                  </button>
                  <span className="chip chip-cat">
                    <span className="chip-dot" style={{ background: color }} />
                    {catLabel(s.category)}
                  </span>
                  <h3>{s.name}</h3>
                  <p>{s.tagline}</p>
                </div>
              );
            })}

            <div className="compare-cell compare-label">{ta('cmp.benefits')}</div>
            {schemes.map((s) => (
              <div className="compare-cell compare-text" key={`b-${s.id}`}>
                {s.benefits}
              </div>
            ))}

            <div className="compare-cell compare-label">{ta('cmp.eligibility')}</div>
            {schemes.map((s) => (
              <div className="compare-cell" key={`e-${s.id}`}>
                <ul className="sm-list check">
                  {s.eligibility.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="compare-cell compare-label">{ta('cmp.documents')}</div>
            {schemes.map((s) => (
              <div className="compare-cell" key={`d-${s.id}`}>
                <ul className="sm-list docs">
                  {s.documents.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="compare-cell compare-label">{ta('cmp.steps')}</div>
            {schemes.map((s) => (
              <div className="compare-cell" key={`s-${s.id}`} style={{ ['--cat' as string]: s.color || categoryColor(s.category) }}>
                <ol className="sm-steps">
                  {s.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ))}

            <div className="compare-cell compare-label">{ta('cmp.portal')}</div>
            {schemes.map((s) => (
              <div className="compare-cell compare-portal" key={`p-${s.id}`}>
                <a className="btn btn-outline btn-sm" href={s.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} /> {ta('cmp.portal')}
                </a>
                <span className="compare-url">{s.url.replace(/^https?:\/\//, '')}</span>
                <small>
                  {ta('cmp.reviewed')}: {s.lastReviewed}
                </small>
              </div>
            ))}

            <div className="compare-cell compare-label" aria-hidden="true" />
            {schemes.map((s) => (
              <div className="compare-cell compare-actions" key={`a-${s.id}`}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAsk(s)}>
                  <MessageCircle size={15} /> {ta('cmp.ask')}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="compare-foot">
          <p className="compare-note">
            <Info size={14} /> {t('sm.note')}
          </p>
          <div className="compare-foot-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={download}>
              <Download size={16} /> {ta('cmp.download')}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={print}>
              <Printer size={16} /> {ta('cmp.print')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
              {ta('cmp.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
