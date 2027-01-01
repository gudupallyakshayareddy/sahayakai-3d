import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  ExternalLink,
  FileCheck,
  FileSearch,
  Flower2,
  GraduationCap,
  HardHat,
  HeartPulse,
  Home as HomeIcon,
  Languages,
  Link2,
  Lock,
  Menu,
  Mic,
  Moon,
  MousePointerClick,
  Play,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchSchemes, type Language, type Scheme } from '../lib/api';
import { CATEGORIES, LANGS, type CategoryId } from '../lib/constants';
import { loadStoredLang, makeT, storeLang, type TFunction, type TKey } from '../lib/i18n';
import { makeAdvT } from '../lib/i18n-advanced';
import { useTheme } from '../lib/theme';
import AccessibilityMenu from '../components/AccessibilityMenu';
import CountdownOverlay from '../components/CountdownOverlay';
import SchemeModal from '../components/SchemeModal';
import SceneBoundary from '../components/SceneBoundary';
import { HeroWheelFallback, SceneSkeleton } from '../components/SceneFallbacks';

// three.js + drei are heavy: load them on demand so first paint stays light.
const HeroScene = lazy(() => import('../components/HeroScene'));

const INTRO_KEY = 'sahayak_intro_seen';

const CATEGORY_ICONS: Record<CategoryId, ReactNode> = {
  Education: <GraduationCap size={22} />,
  Health: <HeartPulse size={22} />,
  Farmers: <Sprout size={22} />,
  Workers: <HardHat size={22} />,
  Women: <Flower2 size={22} />,
  Housing: <HomeIcon size={22} />,
};

const FEATURES: { icon: ReactNode; tKey: TKey; dKey: TKey }[] = [
  { icon: <Mic size={22} />, tKey: 'f.voice.t', dKey: 'f.voice.d' },
  { icon: <FileSearch size={22} />, tKey: 'f.rag.t', dKey: 'f.rag.d' },
  { icon: <ShieldAlert size={22} />, tKey: 'f.guard.t', dKey: 'f.guard.d' },
  { icon: <Boxes size={22} />, tKey: 'f.core.t', dKey: 'f.core.d' },
  { icon: <Languages size={22} />, tKey: 'f.lang.t', dKey: 'f.lang.d' },
  { icon: <Cpu size={22} />, tKey: 'f.local.t', dKey: 'f.local.d' },
];

const STATS: { value: string; key: TKey }[] = [
  { value: '9', key: 'stats.schemes' },
  { value: '3', key: 'stats.languages' },
  { value: '6', key: 'stats.categories' },
  { value: '100%', key: 'stats.cited' },
];

const HOW_STEPS: { icon: ReactNode; tKey: TKey; dKey: TKey }[] = [
  { icon: <Mic size={22} />, tKey: 'how.s1.t', dKey: 'how.s1.d' },
  { icon: <Waves size={22} />, tKey: 'how.s2.t', dKey: 'how.s2.d' },
  { icon: <Search size={22} />, tKey: 'how.s3.t', dKey: 'how.s3.d' },
  { icon: <FileCheck size={22} />, tKey: 'how.s4.t', dKey: 'how.s4.d' },
];

const TRUST_ITEMS: { icon: ReactNode; tKey: TKey; dKey: TKey }[] = [
  { icon: <ShieldCheck size={22} />, tKey: 'trust.t1.t', dKey: 'trust.t1.d' },
  { icon: <Scale size={22} />, tKey: 'trust.t2.t', dKey: 'trust.t2.d' },
  { icon: <Lock size={22} />, tKey: 'trust.t3.t', dKey: 'trust.t3.d' },
  { icon: <Link2 size={22} />, tKey: 'trust.t4.t', dKey: 'trust.t4.d' },
];

const FAQS: { q: TKey; a: TKey }[] = [
  { q: 'faq.q1', a: 'faq.a1' },
  { q: 'faq.q2', a: 'faq.a2' },
  { q: 'faq.q3', a: 'faq.a3' },
  { q: 'faq.q4', a: 'faq.a4' },
  { q: 'faq.q5', a: 'faq.a5' },
];

const DEMO_STEPS: { tKey: TKey; dKey: TKey }[] = [
  { tKey: 'demo.s1.t', dKey: 'demo.s1.d' },
  { tKey: 'demo.s2.t', dKey: 'demo.s2.d' },
  { tKey: 'demo.s3.t', dKey: 'demo.s3.d' },
  { tKey: 'demo.s4.t', dKey: 'demo.s4.d' },
  { tKey: 'demo.s5.t', dKey: 'demo.s5.d' },
];

type LegalKind = 'privacy' | 'terms' | 'disclaimer';

/* ------------------------------------------------------------------ */
/*  Small building blocks                                              */
/* ------------------------------------------------------------------ */

function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <button type="button" className="brand" onClick={onClick} aria-label="SahayakAI 3D home">
      <span className="brand-mark" aria-hidden="true">
        <span className="brand-ring" />
        <span className="brand-core" />
      </span>
      <span className="brand-text">
        Sahayak<span>AI</span> <em>3D</em>
      </span>
    </button>
  );
}

function LangSwitch({ lang, onChange }: { lang: Language; onChange: (l: Language) => void }) {
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          className={lang === l.id ? 'is-active' : ''}
          onClick={() => onChange(l.id)}
          aria-pressed={lang === l.id}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

function DemoVisual({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="dv dv-countdown">
        <div className="dv-ring">
          <span>3</span>
        </div>
        <div className="dv-dots">
          <i className="on" />
          <i />
          <i />
        </div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="dv dv-auth">
        <div className="dv-auth-card">
          <div className="dv-google">
            <span className="dv-g">G</span> Continue with Google
          </div>
          <div className="dv-or">or</div>
          <div className="dv-field" />
          <div className="dv-field" />
          <div className="dv-btn" />
        </div>
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="dv dv-voice">
        <div className="dv-mic">
          <Mic size={26} />
        </div>
        <div className="dv-wave" aria-hidden="true">
          {Array.from({ length: 22 }).map((_, i) => (
            <i key={i} style={{ animationDelay: `${(i % 7) * 0.09}s`, height: `${18 + ((i * 37) % 46)}px` }} />
          ))}
        </div>
        <div className="dv-chip">
          <Waves size={14} /> Whisper → text
        </div>
      </div>
    );
  }
  if (step === 3) {
    return (
      <div className="dv dv-chat">
        <div className="dv-bubble dv-bubble-user">
          <span className="dv-line w70" />
          <span className="dv-line w40" />
        </div>
        <div className="dv-bubble dv-bubble-bot">
          <span className="dv-line w90" />
          <span className="dv-line w80" />
          <span className="dv-line w55" />
          <span className="dv-source">
            <Link2 size={12} /> official source
          </span>
        </div>
        <div className="dv-node-glow" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="dv dv-saved">
      <div className="dv-saved-card">
        <div className="dv-saved-row">
          <span className="dv-check" /> Auto-saved chat
        </div>
        <div className="dv-saved-row">
          <span className="dv-check" /> Eligibility &amp; documents
        </div>
        <div className="dv-saved-row">
          <span className="dv-check" /> Printable checklist
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Landing page                                                       */
/* ------------------------------------------------------------------ */

export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [lang, setLang] = useState<Language>(() => loadStoredLang());
  const t = useMemo(() => makeT(lang), [lang]);
  const ta = useMemo(() => makeAdvT(lang), [lang]);

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [schemeOpen, setSchemeOpen] = useState<Scheme | null>(null);

  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [schemesLoading, setSchemesLoading] = useState(true);
  const [schemesError, setSchemesError] = useState(false);

  // 3 · 2 · 1 intro
  const [introKey, setIntroKey] = useState<number | null>(() => {
    try {
      return sessionStorage.getItem(INTRO_KEY) ? null : 0;
    } catch {
      return 0;
    }
  });
  const [revealKey, setRevealKey] = useState(0);

  const changeLang = (l: Language) => {
    setLang(l);
    storeLang(l);
  };

  const loadSchemes = useCallback(() => {
    setSchemesLoading(true);
    setSchemesError(false);
    fetchSchemes(lang)
      .then((list) => setSchemes(list))
      .catch(() => setSchemesError(true))
      .finally(() => setSchemesLoading(false));
  }, [lang]);

  useEffect(() => {
    loadSchemes();
  }, [loadSchemes]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock page scroll while any modal is open
  useEffect(() => {
    if (!demoOpen && !legal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [demoOpen, legal]);

  // Keyboard controls for the demo & legal modals
  useEffect(() => {
    if (!demoOpen && !legal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDemoOpen(false);
        setLegal(null);
      }
      if (demoOpen) {
        if (e.key === 'ArrowRight') setDemoStep((s) => Math.min(DEMO_STEPS.length - 1, s + 1));
        if (e.key === 'ArrowLeft') setDemoStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [demoOpen, legal]);

  const onIntroDone = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* ignore */
    }
    setIntroKey(null);
    setRevealKey((k) => k + 1);
  }, []);

  const replayIntro = () => {
    try {
      sessionStorage.removeItem(INTRO_KEY);
    } catch {
      /* ignore */
    }
    setIntroKey((k) => (k === null ? 0 : k + 1));
  };

  const scrollTo = (id: string) => {
    setMobileOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goAuth = (mode: 'signin' | 'signup', next?: string) => {
    setMobileOpen(false);
    setDemoOpen(false);
    const params = new URLSearchParams();
    params.set('mode', mode);
    if (next) params.set('next', next);
    navigate(`/auth?${params.toString()}`);
  };

  const openDemo = () => {
    setDemoStep(0);
    setDemoOpen(true);
  };

  const handleCategory = (cat: string) => {
    const next = `/home?tab=schemes&category=${encodeURIComponent(cat)}`;
    if (user) navigate(next);
    else goAuth('signup', next);
  };

  const schemeCount = (cat: string) => schemes.filter((s) => s.category === cat).length;

  const catKey = (id: string) => CATEGORIES.find((c) => c.id === id)?.labelKey ?? 'cat.Education';

  return (
    <div className="landing">
      {/* ============================ NAVBAR ============================ */}
      <header className={`navbar${scrolled ? ' is-scrolled' : ''}`}>
        <div className="container navbar-inner">
          <Logo onClick={() => scrollTo('top')} />

          <nav className="nav-links" aria-label="Primary">
            <button type="button" onClick={() => scrollTo('features')}>{t('nav.features')}</button>
            <button type="button" onClick={() => scrollTo('categories')}>{t('nav.schemes')}</button>
            <button type="button" onClick={() => scrollTo('how')}>{t('nav.how')}</button>
            <button type="button" onClick={() => scrollTo('trust')}>{t('nav.trust')}</button>
            <button type="button" onClick={() => scrollTo('faq')}>{t('nav.faq')}</button>
          </nav>

          <div className="nav-actions">
            <LangSwitch lang={lang} onChange={changeLang} />
            <button type="button" className="icon-btn" onClick={toggleTheme} aria-label="Toggle colour theme">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <AccessibilityMenu lang={lang} ta={ta} />
            {user ? (
              <button type="button" className="btn btn-primary btn-sm nav-cta" onClick={() => navigate('/home')}>
                {t('nav.openApp')} <ArrowRight size={16} />
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-ghost btn-sm nav-signin" onClick={() => goAuth('signin')}>
                  {t('nav.signin')}
                </button>
                <button type="button" className="btn btn-primary btn-sm nav-cta" onClick={() => goAuth('signup')}>
                  {t('nav.getStarted')} <ArrowRight size={16} />
                </button>
              </>
            )}
            <button
              type="button"
              className="icon-btn nav-burger"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="mobile-menu">
            <button type="button" onClick={() => scrollTo('features')}>{t('nav.features')}</button>
            <button type="button" onClick={() => scrollTo('categories')}>{t('nav.schemes')}</button>
            <button type="button" onClick={() => scrollTo('how')}>{t('nav.how')}</button>
            <button type="button" onClick={() => scrollTo('trust')}>{t('nav.trust')}</button>
            <button type="button" onClick={() => scrollTo('faq')}>{t('nav.faq')}</button>
            <div className="mobile-menu-actions">
              <LangSwitch lang={lang} onChange={changeLang} />
              {user ? (
                <button type="button" className="btn btn-primary" onClick={() => navigate('/home')}>
                  {t('nav.openApp')} <ArrowRight size={16} />
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-outline" onClick={() => goAuth('signin')}>{t('nav.signin')}</button>
                  <button type="button" className="btn btn-primary" onClick={() => goAuth('signup')}>
                    {t('nav.getStarted')} <ArrowRight size={16} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* ============================ HERO ============================ */}
        <section className="hero" id="top">
          <div className="hero-bg" aria-hidden="true">
            <span className="hero-orb hero-orb-a" />
            <span className="hero-orb hero-orb-b" />
            <span className="hero-orb hero-orb-c" />
            <span className="hero-grid-bg" />
          </div>

          <div className="container hero-inner">
            <div className="hero-copy" key={revealKey}>
              <span className="badge hero-badge">
                <Sparkles size={14} /> {t('hero.badge')}
              </span>
              <h1 className="hero-title">
                <span className="hero-line hero-line-1">{t('hero.title1')}</span>
                <span className="hero-line hero-line-2 grad-text">{t('hero.title2')}</span>
              </h1>
              <p className="hero-sub">{t('hero.sub')}</p>

              <div className="hero-ctas">
                <button type="button" className="btn btn-primary btn-lg" onClick={() => (user ? navigate('/home') : goAuth('signup'))}>
                  {t('hero.ctaStart')} <ArrowRight size={18} />
                </button>
                <button type="button" className="btn btn-outline btn-lg" onClick={() => scrollTo('categories')}>
                  <Compass size={18} /> {t('hero.ctaExplore')}
                </button>
              </div>

              <div className="hero-demo-row">
                <button type="button" className="link-btn hero-demo-link" onClick={openDemo}>
                  <span className="play-dot"><Play size={12} fill="currentColor" /></span>
                  {t('hero.ctaDemo')}
                </button>
                <span className="dot-sep" aria-hidden="true">•</span>
                <button type="button" className="link-btn replay-btn" onClick={replayIntro}>
                  <RotateCcw size={14} /> {t('hero.replay')}
                </button>
              </div>

              <ul className="hero-pills">
                <li><Check size={15} /> {t('hero.pill1')}</li>
                <li><Check size={15} /> {t('hero.pill2')}</li>
                <li><Check size={15} /> {t('hero.pill3')}</li>
              </ul>
            </div>

            <div className="hero-visual">
              <div className="hero-stage">
                <span className="stage-halo stage-halo-a" aria-hidden="true" />
                <span className="stage-halo stage-halo-b" aria-hidden="true" />
                <SceneBoundary fallback={<HeroWheelFallback lang={lang} onSelect={(c) => handleCategory(c)} />}>
                  <Suspense fallback={<SceneSkeleton variant="hero" label={t('hero.loadingScene')} />}>
                    <HeroScene lang={lang} onSelect={(c) => handleCategory(c)} />
                  </Suspense>
                </SceneBoundary>
              </div>
              <p className="hero-hint">
                <MousePointerClick size={15} /> {t('hero.orbitHint')}
              </p>
            </div>
          </div>

          <button type="button" className="scroll-cue" onClick={() => scrollTo('features')}>
            {t('hero.scroll')} <ChevronDown size={16} />
          </button>
        </section>

        {/* ============================ STATS ============================ */}
        <section className="stats-strip" aria-label="SahayakAI at a glance">
          <div className="container stats-grid">
            {STATS.map((s) => (
              <div className="stat" key={s.key}>
                <div className="stat-value grad-text">{s.value}</div>
                <div className="stat-label">{t(s.key)}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ============================ FEATURES ============================ */}
        <section className="section" id="features">
          <div className="container">
            <div className="section-head reveal">
              <span className="eyebrow">{t('features.eyebrow')}</span>
              <h2>{t('features.title')}</h2>
              <p>{t('features.sub')}</p>
            </div>
            <div className="feature-grid">
              {FEATURES.map((f, i) => (
                <article className="card feature-card reveal" key={f.tKey} style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="feature-top">
                    <span className="feature-icon">{f.icon}</span>
                    <span className="feature-num">0{i + 1}</span>
                  </div>
                  <h3>{t(f.tKey)}</h3>
                  <p>{t(f.dKey)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ============================ CATEGORIES ============================ */}
        <section className="section section-alt" id="categories">
          <div className="container">
            <div className="section-head reveal">
              <span className="eyebrow">{t('cat.eyebrow')}</span>
              <h2>{t('cat.title')}</h2>
              <p>{t('cat.sub')}</p>
            </div>
            <div className="cat-grid">
              {CATEGORIES.map((c, i) => (
                <button
                  type="button"
                  key={c.id}
                  className="cat-card reveal"
                  style={{ ['--cat' as string]: c.color, animationDelay: `${i * 55}ms` }}
                  onClick={() => handleCategory(c.id)}
                >
                  <span className="cat-top">
                    <span className="cat-icon">{CATEGORY_ICONS[c.id]}</span>
                    {!schemesLoading && <span className="cat-count">{schemeCount(c.id)}</span>}
                  </span>
                  <span className="cat-name">{t(c.labelKey)}</span>
                  <span className="cat-desc">{t(c.descKey)}</span>
                  <span className="cat-go">
                    {t('cat.explore')} <ArrowRight size={15} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ============================ SCHEME PACK ============================ */}
        <section className="section" id="schemes">
          <div className="container">
            <div className="section-head reveal">
              <span className="eyebrow">{t('schemes.eyebrow')}</span>
              <h2>{t('schemes.title')}</h2>
              <p>{t('schemes.sub')}</p>
            </div>

            {schemesLoading && (
              <div className="scheme-grid" aria-hidden="true">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div className="card scheme-card skeleton-card" key={i}>
                    <span className="skeleton sk-chip" />
                    <span className="skeleton sk-title" />
                    <span className="skeleton sk-line" />
                    <span className="skeleton sk-line short" />
                  </div>
                ))}
              </div>
            )}

            {!schemesLoading && schemesError && (
              <div className="empty-panel">
                <p>Could not load the scheme pack. Make sure the API server is running.</p>
                <button type="button" className="btn btn-outline btn-sm" onClick={loadSchemes}>
                  <RotateCcw size={15} /> Retry
                </button>
              </div>
            )}

            {!schemesLoading && !schemesError && (
              <div className="scheme-grid">
                {schemes.map((s, i) => (
                  <article
                    className="card scheme-card reveal"
                    key={s.id}
                    style={{ ['--cat' as string]: s.color, animationDelay: `${(i % 4) * 60}ms` }}
                  >
                    <div className="scheme-bar" />
                    <span className="chip chip-cat">
                      <span className="chip-dot" style={{ background: s.color }} />
                      {t(catKey(s.category))}
                    </span>
                    <h3>{s.name}</h3>
                    <p className="scheme-tag">{s.tagline}</p>
                    <div className="scheme-foot">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setSchemeOpen(s)}>
                        {t('schemes.view')}
                      </button>
                      <a
                        className="icon-btn"
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${t('schemes.official')}: ${s.shortName}`}
                        title={t('schemes.official')}
                      >
                        <ExternalLink size={17} />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ============================ HOW IT WORKS ============================ */}
        <section className="section section-alt" id="how">
          <div className="container">
            <div className="section-head reveal">
              <span className="eyebrow">{t('how.eyebrow')}</span>
              <h2>{t('how.title')}</h2>
              <p>{t('how.sub')}</p>
            </div>
            <div className="how-grid">
              {HOW_STEPS.map((s, i) => (
                <article className="how-step reveal" key={s.tKey} style={{ animationDelay: `${i * 80}ms` }}>
                  <div className="how-icon-wrap">
                    <span className="how-icon">{s.icon}</span>
                    <span className="how-num">{i + 1}</span>
                  </div>
                  <h3>{t(s.tKey)}</h3>
                  <p>{t(s.dKey)}</p>
                  {i < HOW_STEPS.length - 1 && <ArrowRight size={18} className="how-arrow" aria-hidden="true" />}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ============================ TRUST ============================ */}
        <section className="section" id="trust">
          <div className="container trust-layout">
            <div className="trust-copy reveal">
              <span className="eyebrow">{t('trust.eyebrow')}</span>
              <h2>{t('trust.title')}</h2>
              <p>{t('trust.sub')}</p>
              <div className="trust-cta">
                <button type="button" className="btn btn-outline" onClick={() => scrollTo('faq')}>
                  {t('nav.faq')} <ArrowRight size={16} />
                </button>
              </div>
            </div>
            <div className="trust-grid">
              {TRUST_ITEMS.map((item, i) => (
                <article className="card trust-card reveal" key={item.tKey} style={{ animationDelay: `${i * 70}ms` }}>
                  <span className="trust-icon">{item.icon}</span>
                  <div>
                    <h3>{t(item.tKey)}</h3>
                    <p>{t(item.dKey)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ============================ FAQ ============================ */}
        <section className="section section-alt" id="faq">
          <div className="container faq-layout">
            <div className="section-head reveal faq-head">
              <span className="eyebrow">{t('faq.eyebrow')}</span>
              <h2>{t('faq.title')}</h2>
            </div>
            <div className="faq-list reveal">
              {FAQS.map((f, i) => {
                const open = faqOpen === i;
                return (
                  <div className={`faq-item${open ? ' is-open' : ''}`} key={f.q}>
                    <button
                      type="button"
                      className="faq-q"
                      onClick={() => setFaqOpen(open ? null : i)}
                      aria-expanded={open}
                      aria-controls={`faq-panel-${i}`}
                    >
                      <span>{t(f.q)}</span>
                      <ChevronDown size={18} className="faq-chevron" />
                    </button>
                    <div className="faq-a" id={`faq-panel-${i}`} hidden={!open}>
                      <p>{t(f.a)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================ CTA ============================ */}
        <section className="cta-section">
          <div className="container">
            <div className="cta-band reveal">
              <span className="cta-glow cta-glow-a" aria-hidden="true" />
              <span className="cta-glow cta-glow-b" aria-hidden="true" />
              <h2>{t('cta.title')}</h2>
              <p>{t('cta.sub')}</p>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => (user ? navigate('/home') : goAuth('signup'))}>
                {user ? t('nav.openApp') : t('cta.button')} <ArrowRight size={18} />
              </button>
              <span className="cta-note">{t('cta.note')}</span>
            </div>
          </div>
        </section>
      </main>

      {/* ============================ FOOTER ============================ */}
      <footer className="footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <Logo onClick={() => scrollTo('top')} />
            <p>{t('footer.tagline')}</p>
          </div>
          <div className="footer-col">
            <h4>{t('footer.product')}</h4>
            <button type="button" onClick={() => scrollTo('features')}>{t('footer.navFeatures')}</button>
            <button type="button" onClick={() => scrollTo('schemes')}>{t('footer.navSchemes')}</button>
            <button type="button" onClick={() => scrollTo('how')}>{t('footer.navHow')}</button>
          </div>
          <div className="footer-col">
            <h4>{t('footer.resources')}</h4>
            <button type="button" onClick={() => scrollTo('faq')}>{t('footer.navFaq')}</button>
            <button type="button" onClick={openDemo}>{t('footer.navDemo')}</button>
            <button type="button" onClick={() => (user ? navigate('/home') : goAuth('signin'))}>
              {user ? t('nav.openApp') : t('footer.navSignin')}
            </button>
          </div>
          <div className="footer-col">
            <h4>{t('footer.legal')}</h4>
            <button type="button" onClick={() => setLegal('privacy')}>{t('footer.privacy')}</button>
            <button type="button" onClick={() => setLegal('terms')}>{t('footer.terms')}</button>
            <button type="button" onClick={() => setLegal('disclaimer')}>{t('footer.disclaimer')}</button>
          </div>
        </div>
        <div className="container footer-bottom">
          <p className="footer-disclaimer">{t('footer.disclaimerText')}</p>
          <p className="footer-copy">© 2026 SahayakAI 3D · {t('footer.rights')}</p>
        </div>
      </footer>

      {/* ============================ INTRO 3·2·1 ============================ */}
      {introKey !== null && <CountdownOverlay key={introKey} lang={lang} onDone={onIntroDone} />}

      {/* ============================ DEMO MODAL ============================ */}
      {demoOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDemoOpen(false);
          }}
        >
          <div className="modal demo-modal" role="dialog" aria-modal="true" aria-labelledby="demo-title">
            <button type="button" className="icon-btn modal-x" onClick={() => setDemoOpen(false)} aria-label={t('demo.close')}>
              <X size={18} />
            </button>
            <div className="demo-visual">
              <DemoVisual step={demoStep} />
            </div>
            <div className="demo-content">
              <span className="eyebrow">
                {String(demoStep + 1).padStart(2, '0')} / {String(DEMO_STEPS.length).padStart(2, '0')}
              </span>
              <h3 id="demo-title">{t(DEMO_STEPS[demoStep].tKey)}</h3>
              <p>{t(DEMO_STEPS[demoStep].dKey)}</p>

              <div className="demo-dots" role="tablist" aria-label="Demo steps">
                {DEMO_STEPS.map((s, i) => (
                  <button
                    key={s.tKey}
                    type="button"
                    role="tab"
                    aria-selected={i === demoStep}
                    aria-label={`Step ${i + 1}`}
                    className={i === demoStep ? 'is-active' : ''}
                    onClick={() => setDemoStep(i)}
                  />
                ))}
              </div>

              <div className="demo-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setDemoStep((s) => Math.max(0, s - 1))}
                  disabled={demoStep === 0}
                >
                  <ChevronLeft size={16} /> {t('demo.prev')}
                </button>
                {demoStep < DEMO_STEPS.length - 1 ? (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setDemoStep((s) => Math.min(DEMO_STEPS.length - 1, s + 1))}>
                    {t('demo.next')} <ChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => (user ? (setDemoOpen(false), navigate('/home')) : goAuth('signup'))}
                  >
                    {t('demo.tryNow')} <ArrowRight size={16} />
                  </button>
                )}
              </div>
              <button type="button" className="link-btn demo-close-link" onClick={() => setDemoOpen(false)}>
                {t('demo.done')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ LEGAL MODAL ============================ */}
      {legal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLegal(null);
          }}
        >
          <div className="modal legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-title">
            <div className="legal-head">
              <h3 id="legal-title">{t(`legal.${legal}Title` as TKey)}</h3>
              <button type="button" className="icon-btn" onClick={() => setLegal(null)} aria-label={t('legal.close')}>
                <X size={18} />
              </button>
            </div>
            <div className="legal-body">
              <p>{t(`legal.${legal}Body` as TKey)}</p>
            </div>
            <div className="legal-foot">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setLegal(null)}>
                {t('legal.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ SCHEME MODAL ============================ */}
      <SchemeModal
        scheme={schemeOpen ? schemes.find((s) => s.id === schemeOpen.id) ?? schemeOpen : null}
        onClose={() => setSchemeOpen(null)}
        t={t}
        ta={ta}
      />
    </div>
  );
}
