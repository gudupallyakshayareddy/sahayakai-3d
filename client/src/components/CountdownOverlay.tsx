import { useCallback, useEffect, useRef, useState } from 'react';
import { SkipForward } from 'lucide-react';
import type { Language } from '../lib/api';
import { makeT } from '../lib/i18n';

interface Props {
  lang: Language;
  onDone: () => void;
}

const STEP_MS = 900;
const READY_MS = 950;
const LEAVE_MS = 480;

/**
 * Cinematic 3 → 2 → 1 → welcome countdown shown over the landing page.
 * Skippable with the button, Esc, Enter or Space.
 */
export default function CountdownOverlay({ lang, onDone }: Props) {
  const t = makeT(lang);
  const [step, setStep] = useState(0); // 0,1,2 => 3,2,1 · 3 => ready
  const [leaving, setLeaving] = useState(false);
  const finished = useRef(false);
  const timers = useRef<number[]>([]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    timers.current.forEach((id) => window.clearTimeout(id));
    setLeaving(true);
    const id = window.setTimeout(onDone, LEAVE_MS);
    timers.current.push(id);
  }, [onDone]);

  useEffect(() => {
    const ids: number[] = [];
    if (step < 3) {
      ids.push(window.setTimeout(() => setStep((s) => (s < 3 ? s + 1 : s)), STEP_MS));
    } else {
      ids.push(window.setTimeout(finish, READY_MS));
    }
    timers.current.push(...ids);
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [step, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      timers.current.forEach((id) => window.clearTimeout(id));
    };
  }, [finish]);

  const progress = leaving ? 100 : step === 0 ? 12 : step === 1 ? 38 : step === 2 ? 64 : 90;

  return (
    <div
      className={`countdown${leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="SahayakAI 3D intro countdown"
    >
      <div className="countdown-glow countdown-glow-a" aria-hidden="true" />
      <div className="countdown-glow countdown-glow-b" aria-hidden="true" />
      <div className="countdown-grid" aria-hidden="true" />

      <div className="countdown-orbit" aria-hidden="true">
        <span className="orbit orbit-1" />
        <span className="orbit orbit-2" />
        <span className="orbit orbit-3" />
      </div>

      {step < 3 ? (
        <div className="countdown-stage" key={step}>
          <div className="countdown-ring" aria-hidden="true">
            <svg viewBox="0 0 240 240">
              <circle cx="120" cy="120" r="106" className="ring-track" />
              <circle cx="120" cy="120" r="106" className="ring-sweep" />
            </svg>
          </div>
          <div className="countdown-num" aria-live="assertive">
            {3 - step}
          </div>
        </div>
      ) : (
        <div className="countdown-stage countdown-ready" key="ready">
          <div className="countdown-mark" aria-hidden="true">
            <span className="mark-dot" />
            <span className="mark-ring" />
          </div>
          <div className="countdown-brand">SahayakAI 3D</div>
          <div className="countdown-ready-text">{t('intro.ready')}</div>
        </div>
      )}

      <div className="countdown-caption">
        <span className="caption-dot" aria-hidden="true" />
        {t('intro.preparing')}
        <span className="caption-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>

      <div className="countdown-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>

      <button type="button" className="countdown-skip" onClick={finish}>
        {t('intro.skip')}
        <SkipForward size={15} />
      </button>
    </div>
  );
}
