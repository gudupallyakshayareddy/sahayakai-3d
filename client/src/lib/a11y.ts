import { useCallback, useEffect, useState } from 'react';

export type TextSize = 'normal' | 'large' | 'xlarge';

export interface A11yPrefs {
  textSize: TextSize;
  contrast: boolean;
}

const A11Y_KEY = 'sahayak_a11y';

const DEFAULTS: A11yPrefs = { textSize: 'normal', contrast: false };

export function readA11y(): A11yPrefs {
  try {
    const raw = localStorage.getItem(A11Y_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<A11yPrefs>;
      const textSize = parsed.textSize === 'large' || parsed.textSize === 'xlarge' ? parsed.textSize : 'normal';
      return { textSize, contrast: Boolean(parsed.contrast) };
    }
  } catch {
    /* storage can be blocked in private mode */
  }
  return { ...DEFAULTS };
}

/** Applies saved accessibility preferences to <html> so every page and CSS token follows them. */
export function applyA11y(prefs: A11yPrefs) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (prefs.textSize === 'normal') root.removeAttribute('data-textsize');
  else root.setAttribute('data-textsize', prefs.textSize);
  if (prefs.contrast) root.setAttribute('data-contrast', 'high');
  else root.removeAttribute('data-contrast');
  try {
    localStorage.setItem(A11Y_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function initA11y() {
  applyA11y(readA11y());
}

export function useA11y(): [A11yPrefs, (patch: Partial<A11yPrefs>) => void] {
  const [prefs, setPrefs] = useState<A11yPrefs>(() => readA11y());

  useEffect(() => {
    applyA11y(prefs);
  }, [prefs]);

  const update = useCallback((patch: Partial<A11yPrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  return [prefs, update];
}
