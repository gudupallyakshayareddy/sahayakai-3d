import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Mic,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LANGS } from '../lib/constants';
import type { Language as LangId } from '../lib/api';
import { loadStoredLang, makeT, storeLang } from '../lib/i18n';
import { makeAdvT } from '../lib/i18n-advanced';
import { useTheme } from '../lib/theme';
import AccessibilityMenu from '../components/AccessibilityMenu';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: Record<string, unknown>) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSI_SRC = 'https://accounts.google.com/gsi/client';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.2 5.2C37 39 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

function CircleMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="auth-orbit-svg">
      <defs>
        <linearGradient id="authRingGrad" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#36e0c2" />
          <stop offset="0.55" stopColor="#7c6cff" />
          <stop offset="1" stopColor="#ffb454" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="19" fill="none" stroke="url(#authRingGrad)" strokeWidth="4" />
      <circle cx="24" cy="24" r="6" fill="#ffb454" />
    </svg>
  );
}

export default function Auth() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, config, loading, login, register, googleDemo, googleCredential, guest } = useAuth();
  const { toast } = useToast();
  const [theme, toggleTheme] = useTheme();

  const [lang, setLang] = useState<LangId>(() => loadStoredLang());
  const t = useMemo(() => makeT(lang), [lang]);
  const ta = useMemo(() => makeAdvT(lang), [lang]);

  const initialMode = params.get('mode') === 'signup' ? 'signup' : 'signin';
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);

  const nextRaw = params.get('next') || '';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/home';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<null | 'form' | 'google' | 'guest'>(null);
  const [error, setError] = useState<string | null>(null);
  const [gsiFailed, setGsiFailed] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  // If the URL mode changes (e.g. browser back/forward), follow it.
  useEffect(() => {
    setMode(params.get('mode') === 'signup' ? 'signup' : 'signin');
    setError(null);
  }, [params]);

  // Signed-in users never need to see this page.
  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [loading, user, next, navigate]);

  const realGoogle = Boolean(config?.googleEnabled && config.googleClientId && !gsiFailed);

  // Real Google Identity Services button (only when GOOGLE_CLIENT_ID is configured)
  useEffect(() => {
    if (!realGoogle || !config?.googleClientId) return;
    let cancelled = false;

    const init = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      const host = googleBtnRef.current;
      if (!gsi || !host) return;
      try {
        gsi.initialize({
          client_id: config.googleClientId,
          callback: async (resp: { credential?: string }) => {
            if (!resp?.credential) {
              setError('Google did not return a credential. Please try again.');
              return;
            }
            setBusy('google');
            setError(null);
            try {
              await googleCredential(resp.credential);
              toast('Signed in with Google', 'success');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
            } finally {
              setBusy(null);
            }
          },
        });
        host.innerHTML = '';
        gsi.renderButton(host, {
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'signup' ? 'signup_with' : 'continue_with',
          width: Math.max(220, Math.min(360, host.clientWidth || 360)),
        });
        setGsiReady(true);
      } catch {
        setGsiFailed(true);
      }
    };

    const existing = document.getElementById('gsi-script') as HTMLScriptElement | null;
    if (window.google?.accounts?.id) {
      init();
      return () => {
        cancelled = true;
      };
    }
    if (existing) {
      existing.addEventListener('load', init);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', init);
      };
    }
    const script = document.createElement('script');
    script.id = 'gsi-script';
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', init);
    script.addEventListener('error', () => setGsiFailed(true));
    document.head.appendChild(script);
    return () => {
      cancelled = true;
      script.removeEventListener('load', init);
    };
  }, [realGoogle, config?.googleClientId, mode, theme, googleCredential, toast]);

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setError(null);
    setPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const em = email.trim();
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_RE.test(em)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (mode === 'signin' && password.length < 1) {
      setError('Please enter your password.');
      return;
    }
    setBusy('form');
    try {
      if (mode === 'signup') {
        const u = await register(name.trim(), em, password);
        toast(`Welcome to SahayakAI, ${u.name.split(' ')[0]}!`, 'success');
      } else {
        const u = await login(em, password);
        toast(`Welcome back, ${u.name.split(' ')[0]}!`, 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setError(null);
    setBusy('google');
    try {
      if (config?.googleEnabled && config.googleClientId) {
        setError('Google Sign-In could not load. Check your internet connection and try again.');
        return;
      }
      const u = await googleDemo();
      toast(`Signed in with Google as ${u.name}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    if (busy) return;
    setError(null);
    setBusy('guest');
    try {
      const u = await guest();
      toast(`Guest session started — welcome, ${u.name}!`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest mode is not available right now.');
    } finally {
      setBusy(null);
    }
  };

  const changeLang = (l: LangId) => {
    setLang(l);
    storeLang(l);
  };

  return (
    <div className="auth-page">
      <header className="auth-top container">
        <button type="button" className="brand" onClick={() => navigate('/')} aria-label="SahayakAI 3D home">
          <span className="brand-mark" aria-hidden="true">
            <span className="brand-ring" />
            <span className="brand-core" />
          </span>
          <span className="brand-text">
            Sahayak<span>AI</span> <em>3D</em>
          </span>
        </button>
        <div className="auth-top-actions">
          <div className="lang-switch" role="group" aria-label="Language">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={lang === l.id ? 'is-active' : ''}
                onClick={() => changeLang(l.id)}
                aria-pressed={lang === l.id}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label="Toggle colour theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <AccessibilityMenu lang={lang} ta={ta} />
        </div>
      </header>

      <div className="container auth-wrap">
        <aside className="auth-art" aria-hidden="false">
          <div className="auth-art-visual" aria-hidden="true">
            <span className="auth-ring auth-ring-1" />
            <span className="auth-ring auth-ring-2" />
            <span className="auth-ring auth-ring-3" />
            <span className="auth-core">
              <CircleMark size={64} />
            </span>
            <span className="auth-sat auth-sat-1" />
            <span className="auth-sat auth-sat-2" />
            <span className="auth-sat auth-sat-3" />
          </div>
          <h2>{t('auth.sideTitle')}</h2>
          <p className="auth-art-sub">{t('auth.sideSub')}</p>
          <ul className="auth-points">
            <li>
              <span className="auth-point-icon"><Mic size={16} /></span>
              {t('auth.side1')}
            </li>
            <li>
              <span className="auth-point-icon"><ShieldCheck size={16} /></span>
              {t('auth.side2')}
            </li>
            <li>
              <span className="auth-point-icon"><Check size={16} /></span>
              {t('auth.side3')}
            </li>
          </ul>
          <p className="auth-privacy">
            <Lock size={14} /> {t('auth.privacy')}
          </p>
        </aside>

        <main className="auth-card card">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'is-active' : ''}
              onClick={() => switchMode('signin')}
            >
              {t('auth.signinBtn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'is-active' : ''}
              onClick={() => switchMode('signup')}
            >
              {t('auth.signupBtn')}
            </button>
          </div>

          <h1>{mode === 'signin' ? t('auth.signinTitle') : t('auth.signupTitle')}</h1>
          <p className="auth-sub">{mode === 'signin' ? t('auth.signinSub') : t('auth.signupSub')}</p>

          {error && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="auth-form">
            {mode === 'signup' && (
              <label className="field">
                <span>{t('auth.name')}</span>
                <div className="input-wrap">
                  <UserIcon size={17} />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    autoComplete="name"
                    maxLength={60}
                    disabled={busy !== null}
                  />
                </div>
              </label>
            )}

            <label className="field">
              <span>{t('auth.email')}</span>
              <div className="input-wrap">
                <Mail size={17} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  maxLength={120}
                  disabled={busy !== null}
                />
              </div>
            </label>

            <label className="field">
              <span>{t('auth.password')}</span>
              <div className="input-wrap">
                <Lock size={17} />
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  maxLength={120}
                  disabled={busy !== null}
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <p className="field-hint">
                {lang === 'hi'
                  ? 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।'
                  : lang === 'te'
                    ? 'పాస్వర్డ్ కనీసం 8 అక్షరాలు ఉండాలి.'
                    : 'Use at least 8 characters for your password.'}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy !== null}>
              {busy === 'form' ? <Loader2 size={18} className="spin" /> : null}
              {mode === 'signin' ? t('auth.signinBtn') : t('auth.signupBtn')}
              {busy !== 'form' && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="auth-divider">
            <span>{t('auth.or')}</span>
          </div>

          <div className="auth-oauth">
            {realGoogle ? (
              <div className="google-real-wrap">
                <div ref={googleBtnRef} className="google-real" />
                {!gsiReady && (
                  <div className="google-placeholder">
                    <Loader2 size={17} className="spin" /> Loading Google Sign-In…
                  </div>
                )}
              </div>
            ) : (
              <button type="button" className="btn btn-google btn-block btn-lg" onClick={handleGoogle} disabled={busy !== null}>
                {busy === 'google' ? <Loader2 size={18} className="spin" /> : <GoogleIcon />}
                {config?.googleEnabled ? t('auth.google') : t('auth.googleDemo')}
              </button>
            )}

            <button type="button" className="btn btn-outline btn-block" onClick={handleGuest} disabled={busy !== null}>
              {busy === 'guest' ? <Loader2 size={17} className="spin" /> : <UserRound size={17} />}
              {t('auth.guest')}
            </button>
          </div>

          {!realGoogle && config?.demoMode !== false && (
            <p className="auth-demo-note">
              {lang === 'hi'
                ? 'डेमो Google साइन-इन लोकल डेमो खाता बनाता है। असली Google OAuth के लिए .env में GOOGLE_CLIENT_ID जोड़ें।'
                : lang === 'te'
                  ? 'డెమో Google సైన్-ఇన్ లోకల్ డెమో ఖాతాను సృష్టిస్తుంది. నిజమైన Google OAuth కోసం .envలో GOOGLE_CLIENT_ID జోడించండి.'
                  : 'Demo Google sign-in creates a local demo account. Add GOOGLE_CLIENT_ID to .env to enable real Google OAuth.'}
            </p>
          )}

          <p className="auth-switch">
            {mode === 'signin' ? t('auth.haveAccount') : t('auth.noAccount')}{' '}
            <button type="button" className="link-btn" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
              {mode === 'signin' ? t('auth.switchSignup') : t('auth.switchSignin')}
            </button>
          </p>

          <button type="button" className="link-btn auth-back" onClick={() => navigate('/')}>
            <ArrowLeft size={15} /> {t('auth.back')}
          </button>
        </main>
      </div>
    </div>
  );
}
