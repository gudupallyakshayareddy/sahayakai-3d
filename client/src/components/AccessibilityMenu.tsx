import { useCallback, useEffect, useRef, useState } from 'react';
import { Accessibility, Square, Volume2, X } from 'lucide-react';
import type { Language } from '../lib/api';
import type { AdvKey, AdvT } from '../lib/i18n-advanced';
import { useA11y, type TextSize } from '../lib/a11y';
import {
  getVoicePrefs,
  listVoices,
  saveVoicePrefs,
  speak,
  speechSupported,
  stopSpeaking,
  subscribeVoices,
  type VoicePrefs,
} from '../lib/voice';

interface Props {
  lang: Language;
  ta: AdvT;
  /** Pass to show the read-aloud + voice controls (available inside the workspace). */
  voice?: { repliesOn: boolean; onToggleReplies: () => void };
}

const SIZES: { id: TextSize; key: AdvKey }[] = [
  { id: 'normal', key: 'a11y.size.normal' },
  { id: 'large', key: 'a11y.size.large' },
  { id: 'xlarge', key: 'a11y.size.xlarge' },
];

export default function AccessibilityMenu({ lang, ta, voice }: Props) {
  const [prefs, updatePrefs] = useA11y();
  const [open, setOpen] = useState(false);
  const [vprefs, setVPrefs] = useState<VoicePrefs>(() => getVoicePrefs());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testing, setTesting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const supported = speechSupported();
  const hasVoice = Boolean(voice) && supported;

  const refreshVoices = useCallback(() => {
    if (hasVoice) setVoices(listVoices(lang));
  }, [hasVoice, lang]);

  const close = useCallback(() => {
    setOpen(false);
    if (testing) {
      stopSpeaking();
      setTesting(false);
    }
  }, [testing]);

  useEffect(() => {
    if (open) setVPrefs(getVoicePrefs());
  }, [open]);

  useEffect(() => {
    if (!open || !hasVoice) return;
    refreshVoices();
    return subscribeVoices(refreshVoices);
  }, [open, hasVoice, refreshVoices]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  // Switching language must not leave a voice sample speaking in the old language.
  useEffect(() => {
    if (testing) {
      stopSpeaking();
      setTesting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(
    () => () => {
      stopSpeaking();
    },
    []
  );

  const setVoicePref = (patch: Partial<VoicePrefs>) => {
    setVPrefs(saveVoicePrefs(patch));
  };

  const runTest = async () => {
    if (testing) {
      stopSpeaking();
      setTesting(false);
      return;
    }
    if (!supported) return;
    setTesting(true);
    await speak(ta('a11y.testLine'), lang, true);
    setTesting(false);
  };

  return (
    <div className={`a11y-menu${open ? ' is-open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="icon-btn a11y-trigger"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={ta('a11y.menu')}
        title={ta('a11y.menu')}
      >
        <Accessibility size={18} />
      </button>

      {open && (
        <div className="a11y-panel" role="dialog" aria-label={ta('a11y.title')}>
          <div className="a11y-head">
            <span>
              <Accessibility size={16} /> {ta('a11y.title')}
            </span>
            <button type="button" className="icon-btn icon-btn-sm" onClick={close} aria-label={ta('a11y.close')}>
              <X size={15} />
            </button>
          </div>

          <div className="a11y-section">
            <span className="a11y-label" id="a11y-size-label">
              {ta('a11y.textSize')}
            </span>
            <div className="a11y-sizes" role="group" aria-labelledby="a11y-size-label">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`a11y-size${prefs.textSize === s.id ? ' is-active' : ''}`}
                  onClick={() => updatePrefs({ textSize: s.id })}
                  aria-pressed={prefs.textSize === s.id}
                >
                  <span className={`a11y-a a11y-a-${s.id}`} aria-hidden="true">
                    A
                  </span>
                  <small>{ta(s.key)}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="a11y-row">
            <div>
              <strong>{ta('a11y.contrast')}</strong>
              <span>{ta('a11y.contrastHint')}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.contrast}
              aria-label={ta('a11y.contrast')}
              className={`switch${prefs.contrast ? ' is-on' : ''}`}
              onClick={() => updatePrefs({ contrast: !prefs.contrast })}
            >
              <span />
            </button>
          </div>

          {voice && (
            <>
              <div className="a11y-divider" />
              {supported ? (
                <>
                  <div className="a11y-row">
                    <div>
                      <strong>{ta('a11y.voiceReplies')}</strong>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={voice.repliesOn}
                      aria-label={ta('a11y.voiceReplies')}
                      className={`switch${voice.repliesOn ? ' is-on' : ''}`}
                      onClick={voice.onToggleReplies}
                    >
                      <span />
                    </button>
                  </div>

                  <label className="a11y-field">
                    <span className="a11y-label">{ta('a11y.voice')}</span>
                    <select value={vprefs.voiceURI} onChange={(e) => setVoicePref({ voiceURI: e.target.value })}>
                      <option value="">{ta('a11y.voiceAuto')}</option>
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                    {voices.length === 0 && <em className="a11y-note">{ta('a11y.voiceNone')}</em>}
                  </label>

                  <label className="a11y-field">
                    <span className="a11y-label">
                      {ta('a11y.speed')} <b>{vprefs.rate.toFixed(2)}×</b>
                    </span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.3}
                      step={0.05}
                      value={vprefs.rate}
                      onChange={(e) => setVoicePref({ rate: Number(e.target.value) })}
                    />
                    <span className="a11y-range-ends" aria-hidden="true">
                      <small>{ta('a11y.speedSlow')}</small>
                      <small>{ta('a11y.speedFast')}</small>
                    </span>
                  </label>

                  <button type="button" className="btn btn-outline btn-sm a11y-test" onClick={() => void runTest()}>
                    {testing ? <Square size={13} fill="currentColor" /> : <Volume2 size={15} />}
                    {testing ? ta('a11y.stopTest') : ta('a11y.test')}
                  </button>
                </>
              ) : (
                <p className="a11y-note">{ta('a11y.speechUnsupported')}</p>
              )}
            </>
          )}

          <p className="a11y-hint">{ta('a11y.hint')}</p>
        </div>
      )}
    </div>
  );
}
