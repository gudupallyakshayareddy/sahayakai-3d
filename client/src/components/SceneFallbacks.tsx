import type { ReactNode } from 'react';
import { Flower2, GraduationCap, HardHat, HeartPulse, Home as HomeIcon, Sprout } from 'lucide-react';
import { CATEGORIES, type CategoryId } from '../lib/constants';
import { makeT, type TFunction } from '../lib/i18n';
import type { Language } from '../lib/api';
import type { CoreState, SceneNode } from './CoreScene';

const CATEGORY_ICONS: Record<CategoryId, ReactNode> = {
  Education: <GraduationCap size={14} />,
  Health: <HeartPulse size={14} />,
  Farmers: <Sprout size={14} />,
  Workers: <HardHat size={14} />,
  Women: <Flower2 size={14} />,
  Housing: <HomeIcon size={14} />,
};

const WHEEL_RADIUS = 36;
const WHEEL_NODES = CATEGORIES.map((c, i) => {
  const angle = (i / CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
  return {
    ...c,
    x: 50 + Math.cos(angle) * WHEEL_RADIUS,
    y: 50 + Math.sin(angle) * WHEEL_RADIUS,
  };
});

interface HeroFallbackProps {
  lang: Language;
  onSelect: (category: CategoryId) => void;
}

/**
 * 2D replacement for the 3D chakra when WebGL is unavailable (or the scene crashed).
 * Every category is a real button, so the landing page stays fully interactive.
 */
export function HeroWheelFallback({ lang, onSelect }: HeroFallbackProps) {
  const t = makeT(lang);
  return (
    <div className="scene-fallback hero-wheel-fallback" data-testid="hero-wheel-fallback">
      <div className="wheel-stage" role="group" aria-label={t('hero.fallbackHint')}>
        <svg className="wheel-spokes" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <linearGradient id="wheelCoreGrad" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#36e0c2" />
              <stop offset="0.55" stopColor="#7c6cff" />
              <stop offset="1" stopColor="#ffb454" />
            </linearGradient>
          </defs>
          {WHEEL_NODES.map((n) => (
            <line
              key={n.id}
              x1="50"
              y1="50"
              x2={n.x}
              y2={n.y}
              stroke={n.color}
              strokeWidth="0.35"
              strokeDasharray="1.3 1.5"
              strokeLinecap="round"
              opacity="0.65"
            />
          ))}
          <circle cx="50" cy="50" r="17" fill="none" stroke="url(#wheelCoreGrad)" strokeWidth="0.45" strokeDasharray="1.6 1.5" opacity="0.8" />
          <circle cx="50" cy="50" r="25" fill="none" stroke="currentColor" strokeWidth="0.22" opacity="0.22" />
        </svg>

        <span className="wheel-core" aria-hidden="true">
          <span className="wheel-core-ring" />
          <span className="wheel-core-glow" />
        </span>

        {WHEEL_NODES.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className="wheel-node"
            style={{ ['--cat' as string]: c.color, left: `${c.x}%`, top: `${c.y}%`, animationDelay: `${i * 70}ms` }}
            onClick={() => onSelect(c.id)}
            aria-label={`${t(c.labelKey)} — ${t(c.descKey)}`}
          >
            <span className="wheel-node-icon">{CATEGORY_ICONS[c.id]}</span>
            <span>{t(c.labelKey)}</span>
          </button>
        ))}
      </div>
      <p className="wheel-hint">{t('hero.fallbackHint')}</p>
    </div>
  );
}

interface CoreFallbackProps {
  state: CoreState;
  nodes: SceneNode[];
  onSelect: (id: string) => void;
  t: TFunction;
}

/**
 * 2D replacement for the 3D Core: a live orb plus clickable scheme chips.
 * Active (matched) schemes glow, so the RAG highlight still reads without WebGL.
 */
export function CoreChipFallback({ state, nodes, onSelect, t }: CoreFallbackProps) {
  return (
    <div className="scene-fallback scene-fallback-dark core-chip-fallback" data-testid="core-chip-fallback">
      <div className={`cloud-core cloud-state-${state}`} aria-hidden="true">
        <span className="cloud-ring cloud-ring-a" />
        <span className="cloud-ring cloud-ring-b" />
        <span className="cloud-orb" />
      </div>
      <p className="cloud-hint">{t('home.fallbackCore')}</p>
      <div className="cloud-chips" role="group" aria-label={t('home.coreTitle')}>
        {nodes.length === 0 && <span className="cloud-empty">{t('home.loadingCore')}</span>}
        {nodes.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`cloud-chip${n.active ? ' is-active' : ''}`}
            style={{ ['--cat' as string]: n.color }}
            onClick={() => onSelect(n.id)}
            title={n.label}
          >
            <span className="cloud-dot" aria-hidden="true" />
            {n.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface SkeletonProps {
  variant: 'hero' | 'core';
  label?: string;
}

/** Shown while the lazy-loaded three.js scene chunk is downloading. */
export function SceneSkeleton({ variant, label }: SkeletonProps) {
  return (
    <div className={`scene-skeleton scene-skeleton-${variant}`} role="status" aria-live="polite">
      <span className="ss-ring ss-ring-a" aria-hidden="true" />
      <span className="ss-ring ss-ring-b" aria-hidden="true" />
      <span className="ss-core" aria-hidden="true" />
      {label && <span className="ss-label">{label}</span>}
    </div>
  );
}
