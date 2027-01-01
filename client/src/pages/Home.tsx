import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Crosshair,
  ExternalLink,
  Globe,
  Info,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquare,
  Mic,
  Plus,
  RotateCcw,
  RotateCw,
  Scale,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ApiError,
  api,
  apiForm,
  checkEligibility,
  createApplication,
  deleteApplication,
  deleteEligibilityProfile,
  fetchSchemes,
  getEligibilityProfile,
  listApplications,
  listFeedback,
  saveEligibilityProfile,
  sendFeedback,
  streamChat,
  updateApplication,
  type ApplicationPatch,
  type ChatMessage,
  type EligibilityInput,
  type EligibilityResponse,
  type EligibilityStatus,
  type FeedbackRating,
  type GraphNode,
  type Language,
  type MatchExplanation,
  type SavedSessionSummary,
  type Scheme,
  type TrackedApplication,
  type User,
} from '../lib/api';
import { CATEGORIES, LANGS, categoryColor } from '../lib/constants';
import { makeT, storeLang, type TFunction, type TKey } from '../lib/i18n';
import { makeAdvT, type AdvKey, type AdvT } from '../lib/i18n-advanced';
import { useTheme } from '../lib/theme';
import {
  beginRecording,
  makeSilentWav,
  recordingSupported,
  speak,
  speechSupported,
  stopSpeaking,
  type Recorder,
} from '../lib/voice';
import type { CoreState, SceneNode } from '../components/CoreScene';
import SchemeModal from '../components/SchemeModal';
import CompareModal from '../components/CompareModal';
import EligibilityWizard from '../components/EligibilityWizard';
import ApplicationsTracker from '../components/ApplicationsTracker';
import AccessibilityMenu from '../components/AccessibilityMenu';
import SceneBoundary from '../components/SceneBoundary';
import { CoreChipFallback, SceneSkeleton } from '../components/SceneFallbacks';

// Lazy-load the three.js Core so the workspace shell renders immediately.
const CoreScene = lazy(() => import('../components/CoreScene'));

type Tab = 'assistant' | 'schemes' | 'eligibility' | 'applications' | 'saved' | 'settings';
type VoiceState = CoreState;

interface SavedSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  nodes: GraphNode[];
  createdAt: string;
  updatedAt: string;
}

const TABS: { id: Tab; labelKey?: TKey; advKey?: AdvKey }[] = [
  { id: 'assistant', labelKey: 'home.tabAssistant' },
  { id: 'schemes', labelKey: 'home.tabSchemes' },
  { id: 'eligibility', advKey: 'tab.eligibility' },
  { id: 'applications', advKey: 'tab.applications' },
  { id: 'saved', labelKey: 'home.tabSaved' },
  { id: 'settings', labelKey: 'home.tabSettings' },
];

const COMPARE_LIMIT = 3;
const REC_LIMIT = 4;

function parseTab(value: string | null): Tab {
  return value === 'schemes' || value === 'eligibility' || value === 'applications' || value === 'saved' || value === 'settings'
    ? value
    : 'assistant';
}

const QUICK_KEYS: TKey[] = ['home.q1', 'home.q2', 'home.q3'];

function uid(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function fmtTime(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(iso: string, lang: Language): string {
  try {
    const locale = lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN';
    return new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function categoryKey(cat: string): TKey {
  return CATEGORIES.find((c) => c.id === cat)?.labelKey ?? 'cat.Education';
}

/* ------------------------- tiny rich-text renderer ------------------------- */

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter((p) => p.length > 0);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
      return <strong key={`${keyPrefix}-${i}`}>{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      return <code key={`${keyPrefix}-${i}`}>{p.slice(1, -1)}</code>;
    }
    return <span key={`${keyPrefix}-${i}`}>{p}</span>;
  });
}

function Rich({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const out: ReactNode[] = [];
  let bullets: string[] = [];

  const flush = () => {
    if (!bullets.length) return;
    const items = bullets;
    bullets = [];
    out.push(
      <ul key={`ul-${out.length}`}>
        {items.map((b, i) => (
          <li key={i}>{inline(b, `ul-${out.length}-${i}`)}</li>
        ))}
      </ul>
    );
  };

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (line.startsWith('• ') || line.startsWith('- ') || line.startsWith('* ')) {
      bullets.push(line.slice(2));
      return;
    }
    flush();
    if (!line) {
      out.push(<span key={`gap-${i}`} className="msg-gap" />);
      return;
    }
    out.push(<p key={`p-${i}`}>{inline(line, `p-${i}`)}</p>);
  });
  flush();

  return <div className="rich">{out}</div>;
}

/* ------------------------------ match explanation ------------------------------ */

function WhyMatched({ matches, t }: { matches: MatchExplanation[]; t: TFunction }) {
  const rows = matches.filter((m) => (m.matchedTerms?.length ?? 0) > 0 || (m.matchedFields?.length ?? 0) > 0);
  if (!rows.length) return null;
  const fieldLabel = (field: string) => t(`home.field.${field}` as TKey);
  return (
    <div className="why-matched" aria-label={t('home.whyMatched')}>
      <div className="why-head">
        <Sparkles size={13} /> {t('home.whyMatched')}
      </div>
      <ul className="why-list">
        {rows.map((m) => {
          const terms = m.matchedTerms || [];
          // "documents" matched in the "documents" field would just repeat itself.
          const fields = (m.matchedFields || []).filter(
            (f) => !terms.some((term) => term.toLowerCase() === f.toLowerCase())
          );
          return (
            <li key={m.schemeId} className="why-row" style={{ ['--cat' as string]: m.color || categoryColor(m.category) }}>
              <span className="why-scheme">
                <span className="why-dot" aria-hidden="true" />
                {m.shortName}
              </span>
              <span className="why-terms">
                {terms.map((term) => (
                  <span className="why-term" key={term}>
                    {term}
                  </span>
                ))}
                {fields.length > 0 && <span className="why-fields">{fields.map(fieldLabel).join(' · ')}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------ message row ------------------------------ */

interface MsgProps {
  m: ChatMessage;
  isLastAssistant: boolean;
  onSuggestion: (text: string) => void;
  onSpeak: (m: ChatMessage) => void;
  speakingId: string | null;
  t: TFunction;
  ta: AdvT;
  disabled: boolean;
  rating?: FeedbackRating;
  onRate?: (m: ChatMessage, rating: FeedbackRating) => void;
}

function MessageRow({ m, isLastAssistant, onSuggestion, onSpeak, speakingId, t, ta, disabled, rating, onRate }: MsgProps) {
  if (m.role === 'user') {
    return (
      <div className="msg msg-user">
        <div className="bubble bubble-user">{m.content}</div>
      </div>
    );
  }

  const hasBadges = Boolean(!m.streaming && (m.blocked || (m.demo && !m.blocked)));
  const showSuggestions = isLastAssistant && !m.blocked && !disabled && !m.streaming && (m.suggestions?.length ?? 0) > 0;

  return (
    <div className="msg msg-assistant">
      <span className="avatar avatar-bot" aria-hidden="true">
        <i />
      </span>
      <div className="msg-body">
        <div className={`bubble bubble-bot${m.blocked ? ' is-blocked' : ''}${m.streaming ? ' is-streaming' : ''}`}>
          {hasBadges && (
            <div className="bubble-badges">
              {m.blocked && (
                <span className="tiny-badge badge-block">
                  <ShieldAlert size={12} /> {t('home.blockedBadge')}
                </span>
              )}
              {m.demo && !m.blocked && (
                <span className="tiny-badge badge-demo" title={t('home.demoNotice')}>
                  <Info size={12} /> {t('home.demoBadge')}
                </span>
              )}
            </div>
          )}

          {m.streaming && !m.content ? (
            <span className="stream-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          ) : (
            <>
              <Rich text={m.content} />
              {m.streaming && <span className="stream-cursor" aria-hidden="true" />}
            </>
          )}

          {!m.streaming && m.sources && m.sources.length > 0 && (
            <div className="sources">
              {m.sources.map((s) => (
                <a
                  key={`${s.title}-${s.url}`}
                  className="source-chip"
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.note}
                >
                  <ExternalLink size={13} />
                  {s.title}
                </a>
              ))}
            </div>
          )}

          {!m.streaming && m.needsHuman && (
            <div className="human-note">
              <Info size={14} />
              <span>
                <strong>{t('home.humanBadge')}: </strong>
                {t('home.humanText')}
              </span>
            </div>
          )}
        </div>

        {!m.streaming && m.content.trim().length > 0 && (
          <div className="msg-tools">
            <button
              type="button"
              className={`msg-speak${speakingId === m.id ? ' is-speaking' : ''}`}
              onClick={() => onSpeak(m)}
              aria-pressed={speakingId === m.id}
              aria-label={speakingId === m.id ? ta('msg.stop') : ta('msg.read')}
              title={speakingId === m.id ? ta('msg.stop') : ta('msg.read')}
              disabled={disabled}
            >
              {speakingId === m.id ? <Square size={12} fill="currentColor" /> : <Volume2 size={14} />}
              <span>{speakingId === m.id ? ta('msg.stop') : ta('msg.read')}</span>
            </button>
            {!m.blocked && onRate && (
              <span className="msg-feedback" role="group" aria-label={ta('fb.helpful')}>
                <button
                  type="button"
                  className={`msg-rate msg-rate-up${rating === 1 ? ' is-on' : ''}`}
                  onClick={() => onRate(m, 1)}
                  aria-pressed={rating === 1}
                  aria-label={ta('fb.helpful')}
                  title={ta('fb.helpful')}
                  disabled={disabled}
                >
                  <ThumbsUp size={14} />
                </button>
                <button
                  type="button"
                  className={`msg-rate msg-rate-down${rating === -1 ? ' is-on' : ''}`}
                  onClick={() => onRate(m, -1)}
                  aria-pressed={rating === -1}
                  aria-label={ta('fb.notHelpful')}
                  title={ta('fb.notHelpful')}
                  disabled={disabled}
                >
                  <ThumbsDown size={14} />
                </button>
              </span>
            )}
          </div>
        )}

        {!m.streaming && !m.blocked && m.matches && m.matches.length > 0 && <WhyMatched matches={m.matches} t={t} />}

        {showSuggestions && (
          <div className="suggestions">
            {m.suggestions!.map((s) => (
              <button key={s} type="button" className="quick-chip" onClick={() => onSuggestion(s)} disabled={disabled}>
                {s}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------- home page ------------------------------- */

export default function Home() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="boot-screen">
        <Loader2 size={26} className="spin" />
        <span>Loading your Sahayak workspace…</span>
      </div>
    );
  }
  if (!user) return <Navigate to="/auth?next=%2Fhome" replace />;
  return <HomeInner user={user} onRequireAuth={() => navigate('/auth?next=%2Fhome', { replace: true })} />;
}

function HomeInner({ user, onRequireAuth }: { user: User; onRequireAuth: () => void }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { logout, updateUser, config } = useAuth();
  const { toast } = useToast();
  const [theme] = useTheme();

  /* ---------------------------- basic ui state ---------------------------- */
  const [lang, setLang] = useState<Language>(() => {
    if (user.preferredLanguage === 'en' || user.preferredLanguage === 'hi' || user.preferredLanguage === 'te') {
      return user.preferredLanguage;
    }
    return 'en';
  });
  const t = useMemo(() => makeT(lang), [lang]);
  const ta = useMemo(() => makeAdvT(lang), [lang]);

  const [tab, setTab] = useState<Tab>(() => parseTab(params.get('tab')));
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [schemeModal, setSchemeModal] = useState<Scheme | null>(null);

  /* ------------------------ compare + read-aloud state ------------------------ */
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  /* ----------------- tracker, saved profile & answer feedback state ----------------- */
  const [applications, setApplications] = useState<TrackedApplication[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [savedProfile, setSavedProfile] = useState<EligibilityInput | null>(null);
  const [savedProfileLoaded, setSavedProfileLoaded] = useState(false);
  const [profileEligibility, setProfileEligibility] = useState<EligibilityResponse | null>(null);
  const [feedback, setFeedback] = useState<Record<string, FeedbackRating>>({});
  const taLatestRef = useRef(ta);
  taLatestRef.current = ta;

  /* ------------------------------ chat state ------------------------------ */
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [input, setInput] = useState('');
  const [voice, setVoice] = useState<VoiceState>('idle');
  const [recSecs, setRecSecs] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [viewKey, setViewKey] = useState(0);

  const messagesRef = useRef<ChatMessage[]>([]);
  const nodesRef = useRef<GraphNode[]>([]);
  const sessionIdRef = useRef<string | null>(null);
  const chatGenRef = useRef(0);
  const busyRef = useRef(false);
  const recorderRef = useRef<Recorder | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const ttsSeqRef = useRef(0);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bootRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);

  /** Stops any speech (auto or manual) and resets the speaking UI state. */
  const haltSpeech = useCallback(() => {
    ttsSeqRef.current += 1;
    stopSpeaking();
    setSpeakingId(null);
    setVoice((v) => (v === 'speaking' ? 'idle' : v));
  }, []);

  /* ----------------------------- schemes tab ----------------------------- */
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  /* ------------------------------ saved tab ------------------------------ */
  const [saved, setSaved] = useState<SavedSessionSummary[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);

  /* ---------------------------- settings form ---------------------------- */
  const [formName, setFormName] = useState(user.name);
  const [formLang, setFormLang] = useState<Language>(lang);
  const [formWhisper, setFormWhisper] = useState<'auto' | Language>(user.whisperLanguage || 'auto');
  const [formVoice, setFormVoice] = useState(user.voiceReplies);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    setFormName(user.name);
    setFormLang(lang);
    setFormWhisper(user.whisperLanguage || 'auto');
    setFormVoice(user.voiceReplies);
  }, [user, lang]);

  /* --------------------------- voice helpers --------------------------- */
  const clearRecTimer = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
  }, []);

  /** Manual "Read aloud" / "Stop reading" toggle for any assistant answer. */
  const speakMessage = useCallback(
    async (m: ChatMessage) => {
      if (!m.content.trim()) return;
      if (speakingId === m.id) {
        haltSpeech();
        return;
      }
      if (!speechSupported()) {
        toast(ta('a11y.speechUnsupported'), 'info');
        return;
      }
      if (voice === 'listening') return;
      if (recorderRef.current) {
        recorderRef.current.cancel();
        recorderRef.current = null;
      }
      clearRecTimer();
      ttsSeqRef.current += 1;
      stopSpeaking();
      const seq = ttsSeqRef.current;
      setSpeakingId(m.id);
      setVoice('speaking');
      await speak(m.content, lang, true);
      if (ttsSeqRef.current === seq) {
        setSpeakingId((cur) => (cur === m.id ? null : cur));
        setVoice((v) => (v === 'speaking' ? 'idle' : v));
      }
    },
    [speakingId, haltSpeech, ta, toast, voice, clearRecTimer, lang]
  );

  /* ------------------------------ autosave ------------------------------ */
  const flushSave = useCallback(async () => {
    // Never persist a half-streamed placeholder bubble.
    const msgs = messagesRef.current.filter((m) => !m.streaming);
    if (!msgs.length) return;
    if (savingRef.current) {
      pendingSaveRef.current = true;
      return;
    }
    savingRef.current = true;
    const gen = chatGenRef.current;
    setSaveState('saving');
    const firstUser = msgs.find((m) => m.role === 'user');
    const payload = {
      id: sessionIdRef.current || undefined,
      title: (firstUser?.content || 'New chat').slice(0, 80),
      messages: msgs.slice(-80),
      nodes: nodesRef.current.slice(-40),
    };
    try {
      const res = await api<{ id: string }>('/sessions', { method: 'POST', body: JSON.stringify(payload) });
      if (chatGenRef.current === gen) {
        if (!sessionIdRef.current) {
          sessionIdRef.current = res.id;
          setSessionId(res.id);
        }
        setSaveState('saved');
      }
    } catch {
      if (chatGenRef.current === gen) setSaveState('error');
    } finally {
      savingRef.current = false;
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        window.setTimeout(() => {
          void flushSave();
        }, 120);
      }
    }
  }, []);

  useEffect(() => {
    if (!messages.length || messages.some((m) => m.streaming)) return;
    const id = window.setTimeout(() => {
      void flushSave();
    }, 800);
    return () => window.clearTimeout(id);
  }, [messages, nodes, flushSave]);

  /* --------------------------- send message (streamed) --------------------------- */
  const sendMessage = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, 2000);
      if (!text || busyRef.current) return;
      busyRef.current = true;
      haltSpeech();
      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;
      const gen = chatGenRef.current;

      const history = messagesRef.current
        .filter((m) => !m.blocked && !m.streaming && (m.role === 'user' || m.role === 'assistant') && m.content.trim())
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 1800) }));

      const userMsg: ChatMessage = { id: uid(), role: 'user', content: text };
      const botId = uid();
      const placeholder: ChatMessage = { id: botId, role: 'assistant', content: '', streaming: true };
      setMessages((prev) => [...prev, userMsg, placeholder]);
      setInput('');
      setVoice('thinking');

      try {
        const res = await streamChat(
          { message: text, language: lang, history },
          {
            signal: controller.signal,
            onDelta: (delta) => {
              if (chatGenRef.current !== gen || controller.signal.aborted) return;
              setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content: (m.content || '') + delta } : m)));
            },
          }
        );
        // A new chat / opened saved chat / logout superseded this request.
        if (chatGenRef.current !== gen || controller.signal.aborted) return;

        const botMsg: ChatMessage = {
          id: botId,
          role: 'assistant',
          content: res.reply,
          sources: res.sources || [],
          suggestions: res.suggestions || [],
          needsHuman: Boolean(res.needsHuman),
          demo: Boolean(res.demo),
          blocked: Boolean(res.blocked),
          matches: res.matches || [],
          streaming: false,
        };
        setMessages((prev) => prev.map((m) => (m.id === botId ? botMsg : m)));
        if (Array.isArray(res.newNodes) && res.newNodes.length) {
          const incoming = res.newNodes.slice(0, 4);
          setNodes((prev) => {
            const map = new Map(prev.map((n) => [n.id, n]));
            incoming.forEach((n) => map.set(n.id, n));
            return Array.from(map.values()).slice(-12);
          });
        }
        if (res.blocked) toast(t('home.guardNotice'), 'info');

        // The answer is complete: let the user type again while speech plays.
        busyRef.current = false;

        const seq = ++ttsSeqRef.current;
        if (user.voiceReplies && speechSupported() && res.reply) {
          setSpeakingId(botId);
          setVoice('speaking');
          await speak(res.reply, lang, true);
          if (ttsSeqRef.current === seq && chatGenRef.current === gen) {
            setSpeakingId((cur) => (cur === botId ? null : cur));
            setVoice('idle');
          }
        } else if (chatGenRef.current === gen) {
          setVoice('idle');
        }
      } catch (err) {
        if (controller.signal.aborted || chatGenRef.current !== gen) return;
        // Drop the placeholder so a failed request never looks like an empty answer.
        setMessages((prev) => prev.filter((m) => m.id !== botId));
        setInput((cur) => cur || text);
        setVoice('idle');
        if (err instanceof ApiError && err.status === 401) onRequireAuth();
        toast(err instanceof ApiError && err.message ? err.message : t('home.errChat'), 'error');
      } finally {
        // Only the request that still owns the slot may release it.
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
          busyRef.current = false;
        }
      }
    },
    [haltSpeech, lang, onRequireAuth, t, toast, user.voiceReplies]
  );

  /* --------------------------- transcription --------------------------- */
  const transcribeAndSend = useCallback(
    async (blob: Blob, isSample: boolean) => {
      haltSpeech();
      setVoice('transcribing');
      try {
        const form = new FormData();
        const ext = isSample ? 'wav' : blob.type.includes('mp4') ? 'mp4' : blob.type.includes('ogg') ? 'ogg' : 'webm';
        form.append('audio', blob, `voice.${ext}`);
        form.append('language', user.whisperLanguage || 'auto');
        if (isSample) form.append('demo', 'sample');
        const res = await apiForm<{ text: string; language: string; demo?: boolean; notice?: string }>('/transcribe', form);
        if (res.demo) toast(res.notice || t('home.demoNotice'), 'info');
        setVoice('idle');
        await sendMessage(res.text);
      } catch {
        setVoice('idle');
        toast(t('home.errTranscribe'), 'error');
      }
    },
    [haltSpeech, sendMessage, t, toast, user.whisperLanguage]
  );

  const toggleMic = useCallback(async () => {
    if (voice === 'listening') {
      const rec = recorderRef.current;
      recorderRef.current = null;
      clearRecTimer();
      if (!rec) {
        setVoice('idle');
        return;
      }
      try {
        const blob = await rec.stop();
        await transcribeAndSend(blob, false);
      } catch {
        setVoice('idle');
        toast(t('home.errTranscribe'), 'error');
      }
      return;
    }
    if (voice !== 'idle' && voice !== 'speaking') return;
    if (!recordingSupported()) {
      toast(t('home.errMicUnsupported'), 'error');
      return;
    }
    haltSpeech();
    try {
      const rec = await beginRecording();
      recorderRef.current = rec;
      setRecSecs(0);
      setVoice('listening');
      recTimerRef.current = window.setInterval(() => setRecSecs((s) => s + 1), 1000);
    } catch {
      setVoice('idle');
      toast(t('home.errMic'), 'error');
    }
  }, [clearRecTimer, haltSpeech, t, toast, transcribeAndSend, voice]);

  const trySampleVoice = useCallback(async () => {
    if (voice !== 'idle' || busyRef.current) return;
    await transcribeAndSend(makeSilentWav(1), true);
  }, [transcribeAndSend, voice]);

  /* ------------------------------ new chat ------------------------------ */
  const newChat = useCallback(() => {
    chatGenRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    haltSpeech();
    if (recorderRef.current) {
      recorderRef.current.cancel();
      recorderRef.current = null;
    }
    clearRecTimer();
    pendingSaveRef.current = false;
    busyRef.current = false;
    messagesRef.current = [];
    nodesRef.current = [];
    sessionIdRef.current = null;
    setMessages([]);
    setNodes([]);
    setSessionId(null);
    setSaveState('idle');
    setInput('');
    setVoice('idle');
    setTab('assistant');
    window.setTimeout(() => inputRef.current?.focus(), 80);
  }, [clearRecTimer, haltSpeech]);

  /* ---------------------------- load session ---------------------------- */
  const openSaved = useCallback(
    async (id: string) => {
      try {
        const s = await api<SavedSession>(`/sessions/${id}`);
        chatGenRef.current += 1;
        streamAbortRef.current?.abort();
        streamAbortRef.current = null;
        haltSpeech();
        const loaded = (s.messages || []).map((m, i) => ({ ...m, streaming: false, id: m.id || `${s.id}-${i}` }));
        messagesRef.current = loaded;
        nodesRef.current = s.nodes || [];
        sessionIdRef.current = s.id;
        setMessages(loaded);
        setNodes(s.nodes || []);
        setSessionId(s.id);
        setSaveState('saved');
        setVoice('idle');
        busyRef.current = false;
        setTab('assistant');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not open that saved chat.', 'error');
      }
    },
    [haltSpeech, toast]
  );

  /* ------------------- schemes: fetch in the active language ------------------- */
  useEffect(() => {
    let cancelled = false;
    fetchSchemes(lang)
      .then((list) => {
        if (!cancelled) setSchemes(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lang]);

  /* ------------- tracker, saved profile & feedback: load + personalise ------------- */
  useEffect(() => {
    let cancelled = false;
    listApplications()
      .then((list) => {
        if (!cancelled) setApplications(list);
      })
      .catch(() => {
        if (!cancelled) toast(taLatestRef.current('app.loadErr'), 'error');
      })
      .finally(() => {
        if (!cancelled) setAppsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    getEligibilityProfile()
      .then((r) => {
        if (!cancelled) setSavedProfile(r.profile);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSavedProfileLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    listFeedback()
      .then((r) => {
        if (cancelled) return;
        const map: Record<string, FeedbackRating> = {};
        (r.feedback || []).forEach((f) => {
          if (f.rating === 1 || f.rating === -1) map[f.messageId] = f.rating;
        });
        setFeedback(map);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-run the public eligibility check whenever the saved profile or language changes.
  useEffect(() => {
    if (!savedProfileLoaded) return;
    if (!savedProfile) {
      setProfileEligibility(null);
      return;
    }
    let cancelled = false;
    checkEligibility({ ...savedProfile, language: lang })
      .then((res) => {
        if (!cancelled) setProfileEligibility(res);
      })
      .catch(() => {
        if (!cancelled) setProfileEligibility(null);
      });
    return () => {
      cancelled = true;
    };
  }, [savedProfile, savedProfileLoaded, lang]);

  /* --------------------------- boot: URL params --------------------------- */
  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    const cat = params.get('category');
    if (cat && CATEGORIES.some((c) => c.id === cat)) {
      setCategoryFilter(cat);
      setTab('schemes');
    }
    const chat = params.get('chat');
    if (chat) void openSaved(chat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------- keep URL tab in sync ------------------------- */
  useEffect(() => {
    const current = params.get('tab');
    const norm = parseTab(current);
    if (norm !== tab) {
      const next = new URLSearchParams(params);
      next.set('tab', tab);
      next.delete('category');
      next.delete('chat');
      setParams(next, { replace: true });
    }
  }, [tab, params, setParams]);

  /* ------------------------- saved chats fetching ------------------------- */
  const loadSaved = useCallback(async () => {
    setSavedLoading(true);
    try {
      const r = await api<{ sessions: SavedSessionSummary[] }>('/sessions');
      setSaved(r.sessions || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load saved chats.', 'error');
    } finally {
      setSavedLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (tab === 'saved') void loadSaved();
  }, [tab, loadSaved]);

  const deleteSaved = async (id: string) => {
    if (!window.confirm(t('home.deleteConfirm'))) return;
    try {
      await api(`/sessions/${id}`, { method: 'DELETE' });
      setSaved((prev) => prev.filter((s) => s.id !== id));
      if (sessionIdRef.current === id) {
        chatGenRef.current += 1;
        streamAbortRef.current?.abort();
        streamAbortRef.current = null;
        busyRef.current = false;
        sessionIdRef.current = null;
        setSessionId(null);
        setSaveState('idle');
      }
      toast(t('home.sessionDeleted'), 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete that chat.', 'error');
    }
  };

  /* --------------------------- language / voice --------------------------- */
  const changeLang = useCallback(
    async (l: Language) => {
      if (l === lang) return;
      setLang(l);
      storeLang(l);
      haltSpeech();
      try {
        await updateUser({ preferredLanguage: l });
      } catch {
        /* preference sync is best-effort */
      }
    },
    [haltSpeech, lang, updateUser]
  );

  const toggleVoiceReplies = useCallback(async () => {
    const next = !user.voiceReplies;
    if (!next) haltSpeech();
    try {
      await updateUser({ voiceReplies: next });
      toast(next ? t('home.voiceOn') : t('home.voiceOff'), 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update that setting.', 'error');
    }
  }, [haltSpeech, t, toast, updateUser, user.voiceReplies]);

  /* ------------------------------ settings ------------------------------ */
  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    if (formName.trim().length < 2) {
      toast('Please enter a display name with at least 2 characters.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await updateUser({
        name: formName.trim(),
        preferredLanguage: formLang,
        whisperLanguage: formWhisper,
        voiceReplies: formVoice,
      });
      if (formLang !== lang) {
        setLang(formLang);
        storeLang(formLang);
      }
      if (!formVoice) haltSpeech();
      toast(t('home.settingsSaved'), 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  /* ------------------------------- account ------------------------------- */
  const handleLogout = () => {
    chatGenRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    haltSpeech();
    if (recorderRef.current) {
      recorderRef.current.cancel();
      recorderRef.current = null;
    }
    clearRecTimer();
    logout();
    toast(t('home.signedOut'), 'info');
    navigate('/', { replace: true });
  };

  /* --------------------------- outside click menu --------------------------- */
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  /* ----------------------------- auto scroll ----------------------------- */
  useEffect(() => {
    if (tab !== 'assistant') return;
    const el = chatScrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, voice, tab]);

  /* ------------------------------- cleanup ------------------------------- */
  useEffect(
    () => () => {
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
      if (recorderRef.current) {
        recorderRef.current.cancel();
        recorderRef.current = null;
      }
      stopSpeaking();
    },
    []
  );

  /* ------------------------------ derived data ------------------------------ */
  const sceneNodes: SceneNode[] = useMemo(() => {
    const activeIds = new Set(nodes.map((n) => n.id));
    const list: SceneNode[] = schemes.map((s) => ({
      id: s.id,
      label: s.shortName,
      group: s.category,
      color: s.color || categoryColor(s.category),
      active: activeIds.has(s.id),
    }));
    const known = new Set(schemes.map((s) => s.id));
    nodes
      .filter((n) => !known.has(n.id))
      .forEach((n) => list.push({ id: n.id, label: n.label, group: n.group, color: '#7c6cff', active: true }));
    return list;
  }, [schemes, nodes]);

  const activeSchemes = useMemo(() => schemes.filter((s) => nodes.some((n) => n.id === s.id)), [schemes, nodes]);

  // Keywords from the most recent answer, shown beside each focused scheme.
  const latestMatchById = useMemo(() => {
    const map = new Map<string, MatchExplanation>();
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.role === 'assistant' && !m.streaming && m.matches?.length) {
        m.matches.forEach((x) => map.set(x.schemeId, x));
        break;
      }
    }
    return map;
  }, [messages]);

  const modalScheme = schemeModal ? schemes.find((s) => s.id === schemeModal.id) ?? schemeModal : null;

  const eligibilityByScheme = useMemo(() => {
    const map = new Map<string, { status: EligibilityStatus; reason: string }>();
    profileEligibility?.results.forEach((r) => map.set(r.schemeId, { status: r.status, reason: r.topReason }));
    return map;
  }, [profileEligibility]);

  const recommended = useMemo(() => {
    if (!profileEligibility) return [];
    const rank: Record<EligibilityStatus, number> = { eligible: 0, likely: 1, not_eligible: 2 };
    return [...profileEligibility.results]
      .filter((r) => r.status === 'eligible' || r.status === 'likely')
      .sort((a, b) => rank[a.status] - rank[b.status])
      .slice(0, REC_LIMIT);
  }, [profileEligibility]);

  const trackedIds = useMemo(() => applications.map((a) => a.schemeId), [applications]);

  const filteredSchemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schemes.filter((s) => {
      const catOk = categoryFilter === 'All' || s.category === categoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return [s.name, s.shortName, s.tagline, s.summary, s.benefits, s.category, ...s.eligibility, ...s.documents, ...s.steps]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [schemes, search, categoryFilter]);

  const voiceLabel = {
    idle: t('home.idle'),
    listening: t('home.listening'),
    transcribing: t('home.transcribing'),
    thinking: t('home.thinking'),
    speaking: t('home.speaking'),
  }[voice];

  const busyVoice = voice === 'thinking' || voice === 'transcribing';

  /* ------------------------------- actions ------------------------------- */
  const submitText = (e?: FormEvent) => {
    e?.preventDefault();
    if (busyVoice || voice === 'listening') return;
    void sendMessage(input);
  };

  const onInputKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitText();
    }
  };

  const askAbout = (scheme: Scheme) => {
    setSchemeModal(null);
    setTab('assistant');
    window.setTimeout(() => {
      void sendMessage(`Tell me about ${scheme.shortName}. What are the benefits, which documents are needed, and how do I apply?`);
    }, 60);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= COMPARE_LIMIT) {
        toast(ta('cmp.max'), 'info');
        return prev;
      }
      return [...prev, id];
    });
  };

  const compareSchemes = useMemo(
    () => compareIds.map((id) => schemes.find((s) => s.id === id)).filter((s): s is Scheme => Boolean(s)),
    [compareIds, schemes]
  );

  useEffect(() => {
    if (compareOpen && compareSchemes.length < 2) setCompareOpen(false);
  }, [compareOpen, compareSchemes.length]);

  const openSchemeFromScene = (id: string) => {
    const s = schemes.find((x) => x.id === id);
    if (s) setSchemeModal(s);
  };

  /* ------------------- tracker / saved profile / feedback actions ------------------- */
  const addApplication = useCallback(
    async (schemeId: string): Promise<boolean> => {
      try {
        const res = await createApplication(schemeId);
        setApplications((prev) => {
          const exists = prev.some((a) => a.id === res.application.id);
          return exists ? prev.map((a) => (a.id === res.application.id ? res.application : a)) : [res.application, ...prev];
        });
        toast(res.existed ? ta('app.alreadyTracked') : ta('app.trackedToast'), res.existed ? 'info' : 'success');
        return true;
      } catch (err) {
        toast(err instanceof Error && err.message ? err.message : ta('app.trackErr'), 'error');
        return false;
      }
    },
    [ta, toast]
  );

  const updateApplicationHandler = useCallback(async (id: string, patch: ApplicationPatch): Promise<void> => {
    const res = await updateApplication(id, patch);
    setApplications((prev) => prev.map((a) => (a.id === id ? res.application : a)));
  }, []);

  const removeApplicationHandler = useCallback(async (id: string): Promise<void> => {
    await deleteApplication(id);
    setApplications((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const saveProfileHandler = useCallback(async (profile: EligibilityInput): Promise<boolean> => {
    try {
      const res = await saveEligibilityProfile(profile);
      setSavedProfile(res.profile);
      return true;
    } catch {
      return false;
    }
  }, []);

  const removeProfileHandler = useCallback(async (): Promise<boolean> => {
    try {
      await deleteEligibilityProfile();
      setSavedProfile(null);
      return true;
    } catch {
      return false;
    }
  }, []);

  const trackFromModal = (scheme: Scheme) => {
    setSchemeModal(null);
    void (async () => {
      const ok = await addApplication(scheme.id);
      if (ok) setTab('applications');
    })();
  };

  const rateMessage = useCallback(
    async (m: ChatMessage, rating: FeedbackRating) => {
      if (m.role !== 'assistant' || !m.id) return;
      const prevRating = feedback[m.id];
      const next: 1 | -1 | 0 = prevRating === rating ? 0 : rating;
      setFeedback((prev) => {
        const copy = { ...prev };
        if (next === 0) delete copy[m.id];
        else copy[m.id] = next;
        return copy;
      });
      let query = '';
      const list = messagesRef.current;
      const idx = list.findIndex((x) => x.id === m.id);
      if (idx >= 0) {
        for (let j = idx - 1; j >= 0; j -= 1) {
          if (list[j].role === 'user') {
            query = list[j].content;
            break;
          }
        }
      }
      try {
        await sendFeedback({
          messageId: m.id,
          rating: next,
          query: query.slice(0, 500),
          reply: m.content.slice(0, 2500),
        });
        toast(next === 0 ? ta('fb.removed') : ta('fb.thanks'), 'success');
      } catch {
        setFeedback((prev) => {
          const copy = { ...prev };
          if (prevRating) copy[m.id] = prevRating;
          else delete copy[m.id];
          return copy;
        });
        toast(ta('fb.err'), 'error');
      }
    },
    [feedback, ta, toast]
  );

  const saveLabel = saveState === 'saving' ? t('home.saving') : saveState === 'saved' ? t('home.saveSaved') : saveState === 'error' ? t('home.saveError') : '';

  /* --------------------------------- render --------------------------------- */
  return (
    <div className="app">
      {/* ============================ APP HEADER ============================ */}
      <header className="app-header">
        <div className="app-header-inner">
          <button type="button" className="brand" onClick={() => setTab('assistant')} aria-label="SahayakAI 3D">
            <span className="brand-mark" aria-hidden="true">
              <span className="brand-ring" />
              <span className="brand-core" />
            </span>
            <span className="brand-text">
              Sahayak<span>AI</span> <em>3D</em>
            </span>
          </button>

          <nav className="app-tabs" aria-label="Workspace">
            {TABS.map((tb) => {
              const label = tb.labelKey ? t(tb.labelKey) : tb.advKey ? ta(tb.advKey) : tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  className={`app-tab${tab === tb.id ? ' is-active' : ''}`}
                  onClick={() => setTab(tb.id)}
                  aria-current={tab === tb.id ? 'page' : undefined}
                  aria-label={label}
                  title={label}
                >
                  {tb.id === 'assistant' && <Sparkles size={15} />}
                  {tb.id === 'schemes' && <Search size={15} />}
                  {tb.id === 'eligibility' && <ClipboardCheck size={15} />}
                  {tb.id === 'applications' && <Briefcase size={15} />}
                  {tb.id === 'saved' && <MessageSquare size={15} />}
                  {tb.id === 'settings' && <Settings size={15} />}
                  <span>{label}</span>
                  {tb.id === 'applications' && applications.length > 0 && <em className="tab-badge">{applications.length}</em>}
                  {tb.id === 'saved' && saved.length > 0 && <em className="tab-badge">{saved.length}</em>}
                </button>
              );
            })}
          </nav>

          <div className="app-actions">
            <div className="lang-select-wrap" title={t('home.language')}>
              <Globe size={15} />
              <select value={lang} onChange={(e) => void changeLang(e.target.value as Language)} aria-label={t('home.language')}>
                {LANGS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className={`icon-btn voice-toggle${user.voiceReplies ? ' is-on' : ''}`}
              onClick={() => void toggleVoiceReplies()}
              aria-label={user.voiceReplies ? t('home.voiceOn') : t('home.voiceOff')}
              aria-pressed={user.voiceReplies}
              title={user.voiceReplies ? t('home.voiceOn') : t('home.voiceOff')}
            >
              {user.voiceReplies ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>

            <AccessibilityMenu
              lang={lang}
              ta={ta}
              voice={{ repliesOn: user.voiceReplies, onToggleReplies: () => void toggleVoiceReplies() }}
            />

            <div className="user-menu" ref={menuRef}>
              <button
                type="button"
                className="user-chip"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span className="avatar-sm">
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    initials(user.name)
                  )}
                </span>
                <span className="user-name">{user.name.split(' ')[0]}</span>
                <ChevronDown size={15} />
              </button>
              {menuOpen && (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-head">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setTab('settings');
                    }}
                  >
                    <Settings size={15} /> {t('home.tabSettings')}
                  </button>
                  <button type="button" role="menuitem" className="danger" onClick={handleLogout}>
                    <LogOut size={15} /> {t('home.logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* ============================ ASSISTANT TAB ============================ */}
        {tab === 'assistant' && (
          <div className="assistant-view">
            <section className="chat-panel card" aria-label={t('home.tabAssistant')}>
              <div className="chat-head">
                <div className="chat-head-left">
                  <span className={`status-dot status-${voice}`} aria-hidden="true" />
                  <div className="chat-head-text">
                    <strong>{t('home.sahayak')}</strong>
                    <span>{voiceLabel}</span>
                  </div>
                </div>
                <div className="chat-head-right">
                  {saveLabel && <span className={`save-chip save-${saveState}`}>{saveLabel}</span>}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={newChat}>
                    <Plus size={16} /> {t('home.newChat')}
                  </button>
                </div>
              </div>

              <div className="chat-scroll" ref={chatScrollRef} aria-live="polite">
                {messages.length === 0 ? (
                  <div className="chat-empty">
                    <div className="chat-empty-orb" aria-hidden="true">
                      <span />
                    </div>
                    <h2>{t('home.welcomeTitle')}</h2>
                    <p>{t('home.welcomeSub')}</p>
                    <div className="quick-list">
                      {QUICK_KEYS.map((k, i) => (
                        <button
                          key={k}
                          type="button"
                          className="quick-chip quick-chip-lg"
                          onClick={() => void sendMessage(t(k))}
                          disabled={voice !== 'idle'}
                        >
                          <span className="quick-idx">{i + 1}</span>
                          <span>{t(k)}</span>
                          <ArrowUpRight size={15} />
                        </button>
                      ))}
                    </div>
                    <button type="button" className="chat-el-cta" onClick={() => setTab('eligibility')}>
                      <span className="chat-el-cta-icon" aria-hidden="true">
                        <ClipboardCheck size={17} />
                      </span>
                      <span className="chat-el-cta-text">
                        <strong>{ta('el.cta')}</strong>
                        <small>{ta('el.sub')}</small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                  </div>
                ) : (
                  <>
                    {messages.map((m, i) => (
                      <MessageRow
                        key={m.id || i}
                        m={m}
                        isLastAssistant={m.role === 'assistant' && i === messages.length - 1}
                        onSuggestion={(s) => void sendMessage(s)}
                        onSpeak={(m) => void speakMessage(m)}
                        speakingId={speakingId}
                        t={t}
                        ta={ta}
                        disabled={voice === 'thinking' || voice === 'transcribing'}
                        rating={feedback[m.id]}
                        onRate={(msg, rating) => void rateMessage(msg, rating)}
                      />
                    ))}
                    {(voice === 'transcribing' || (voice === 'thinking' && !messages.some((m) => m.streaming))) && (
                      <div className="msg msg-assistant">
                        <span className="avatar avatar-bot" aria-hidden="true">
                          <i />
                        </span>
                        <div className="msg-body">
                          <div className="bubble bubble-bot typing" aria-label={voiceLabel}>
                            <span />
                            <span />
                            <span />
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="composer">
                {(voice === 'listening' || voice === 'transcribing') && (
                  <div className={`rec-bar${voice === 'listening' ? ' is-live' : ''}`}>
                    {voice === 'listening' ? (
                      <>
                        <span className="rec-dot" aria-hidden="true" />
                        <span className="rec-text">{t('home.listening')}</span>
                        <span className="rec-time">{fmtTime(recSecs)}</span>
                      </>
                    ) : (
                      <>
                        <Loader2 size={15} className="spin" />
                        <span className="rec-text">{t('home.transcribing')}</span>
                      </>
                    )}
                  </div>
                )}

                <form className="composer-form" onSubmit={submitText}>
                  <button
                    type="button"
                    className={`mic-btn${voice === 'listening' ? ' is-recording' : ''}`}
                    onClick={() => void toggleMic()}
                    disabled={voice === 'thinking' || voice === 'transcribing'}
                    aria-label={voice === 'listening' ? t('home.stop') : t('home.mic')}
                    title={voice === 'listening' ? t('home.stop') : t('home.mic')}
                  >
                    {voice === 'listening' ? <Square size={17} fill="currentColor" /> : <Mic size={20} />}
                  </button>
                  <textarea
                    ref={inputRef}
                    className="composer-input"
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={onInputKey}
                    placeholder={t('home.placeholder')}
                    maxLength={2000}
                    disabled={voice === 'thinking' || voice === 'transcribing' || voice === 'listening'}
                    aria-label={t('home.placeholder')}
                  />
                  <button
                    type="submit"
                    className="send-btn"
                    disabled={!input.trim() || voice === 'thinking' || voice === 'transcribing' || voice === 'listening'}
                    aria-label={t('home.send')}
                    title={t('home.send')}
                  >
                    {voice === 'thinking' ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
                  </button>
                </form>

                <div className="composer-foot">
                  <span className="composer-hint">
                    {voice === 'listening' ? t('home.stop') : voice === 'speaking' ? t('home.speaking') : t('home.idle')}
                  </span>
                  {config?.demoMode && (
                    <button
                      type="button"
                      className="link-btn demo-voice-btn"
                      onClick={() => void trySampleVoice()}
                      disabled={voice !== 'idle'}
                    >
                      <Waves size={14} /> {t('home.demoVoice')}
                    </button>
                  )}
                </div>
              </div>
            </section>

            <aside className="core-panel">
              <div className="core-card card">
                <div className="core-head">
                  <div>
                    <span className="eyebrow">{t('home.brand')}</span>
                    <h3>{t('home.coreTitle')}</h3>
                  </div>
                  <span className={`core-state state-${voice}`}>
                    <i aria-hidden="true" />
                    {voiceLabel}
                  </span>
                </div>

                <div className="core-canvas-wrap" key={viewKey}>
                  <SceneBoundary
                    fallback={<CoreChipFallback state={voice} nodes={sceneNodes} onSelect={openSchemeFromScene} t={t} />}
                  >
                    <Suspense fallback={<SceneSkeleton variant="core" label={t('home.loadingCore')} />}>
                      <CoreScene
                        state={voice}
                        nodes={sceneNodes}
                        onSelect={openSchemeFromScene}
                        autoRotate={autoRotate}
                        theme={theme}
                        t={t}
                      />
                    </Suspense>
                  </SceneBoundary>
                </div>

                <div className="core-controls">
                  <span className="core-hint">{t('home.coreHint')}</span>
                  <div className="core-btns">
                    <button
                      type="button"
                      className={`chip-btn${autoRotate ? ' is-on' : ''}`}
                      onClick={() => setAutoRotate((v) => !v)}
                      aria-pressed={autoRotate}
                    >
                      <RotateCw size={14} /> {t('home.spin')}
                    </button>
                    <button type="button" className="chip-btn" onClick={() => setViewKey((k) => k + 1)}>
                      <Crosshair size={14} /> {t('home.resetView')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="focus-card card">
                <h4>
                  <Sparkles size={15} /> {t('home.matched')}
                </h4>
                {activeSchemes.length === 0 ? (
                  <p className="focus-empty">{t('home.noMatched')}</p>
                ) : (
                  <div className="focus-list">
                    {activeSchemes.map((s) => {
                      const why = latestMatchById.get(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className="focus-item"
                          style={{ ['--cat' as string]: s.color || categoryColor(s.category) }}
                          onClick={() => setSchemeModal(s)}
                        >
                          <span className="focus-dot" aria-hidden="true" />
                          <span className="focus-text">
                            <strong>{s.shortName}</strong>
                            <em>{t(categoryKey(s.category))}</em>
                            {why && why.matchedTerms.length > 0 && (
                              <span className="focus-why">
                                <Sparkles size={11} /> {why.matchedTerms.slice(0, 3).join(' · ')}
                              </span>
                            )}
                          </span>
                          <ChevronRight size={16} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* ============================ SCHEMES TAB ============================ */}
        {tab === 'schemes' && (
          <section className="tab-view">
            <div className="view-head">
              <span className="eyebrow">{t('home.tabSchemes')}</span>
              <h2>{t('schemes.title')}</h2>
              <p>{t('schemes.sub')}</p>
            </div>

            <div className="scheme-toolbar card">
              <div className="search-wrap">
                <Search size={17} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('home.searchSchemes')}
                  aria-label={t('home.searchSchemes')}
                />
                {search && (
                  <button type="button" className="icon-btn icon-btn-sm" onClick={() => setSearch('')} aria-label={t('home.clearSearch')}>
                    <X size={15} />
                  </button>
                )}
              </div>
              <div className="filter-chips" role="group" aria-label={t('cat.eyebrow')}>
                <button
                  type="button"
                  className={`filter-chip${categoryFilter === 'All' ? ' is-active' : ''}`}
                  onClick={() => setCategoryFilter('All')}
                >
                  {t('home.all')}
                </button>
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`filter-chip${categoryFilter === c.id ? ' is-active' : ''}`}
                    style={{ ['--cat' as string]: c.color }}
                    onClick={() => setCategoryFilter(c.id)}
                  >
                    <span className="chip-dot" style={{ background: c.color }} />
                    {t(c.labelKey)}
                  </button>
                ))}
              </div>
            </div>

            <p className="cmp-hint">
              <Scale size={14} /> {ta('cmp.hint')}
            </p>

            {recommended.length > 0 && (
              <section className="card rec-card" aria-labelledby="rec-title">
                <div className="rec-head">
                  <div>
                    <span className="eyebrow">
                      <Sparkles size={13} /> {ta('rec.title')}
                    </span>
                    <h3 id="rec-title">{ta('rec.title')}</h3>
                    <p>{ta('rec.sub')}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm rec-manage-btn" onClick={() => setTab('eligibility')}>
                    {ta('rec.manage')} <ChevronRight size={15} />
                  </button>
                </div>
                <div className="rec-grid">
                  {recommended.map((r) => {
                    const s = schemes.find((x) => x.id === r.schemeId);
                    const recLabel = ta(r.status === 'eligible' ? 'rec.eligible' : 'rec.likely');
                    return (
                      <button
                        key={r.schemeId}
                        type="button"
                        className={`rec-item is-${r.status}`}
                        style={{ ['--cat' as string]: r.color || '#0f766e' }}
                        onClick={() => {
                          if (s) setSchemeModal(s);
                        }}
                        disabled={!s}
                        aria-label={`${r.name} — ${recLabel}`}
                      >
                        <span className="rec-item-top">
                          <span className="rec-pill">
                            {r.status === 'eligible' ? <CircleCheck size={13} /> : <CircleHelp size={13} />}
                            {recLabel}
                          </span>
                          <ChevronRight size={15} />
                        </span>
                        <strong>{r.name}</strong>
                        <span className="rec-reason">{r.topReason}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {filteredSchemes.length === 0 ? (
              <div className="empty-panel">
                <p>{t('home.noSchemes')}</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('All');
                  }}
                >
                  <RotateCcw size={15} /> {t('home.clearSearch')}
                </button>
              </div>
            ) : (
              <div className="scheme-grid">
                {filteredSchemes.map((s) => {
                  const inCompare = compareIds.includes(s.id);
                  const elInfo = eligibilityByScheme.get(s.id);
                  const isTracked = trackedIds.includes(s.id);
                  return (
                  <article className={`card scheme-card${inCompare ? ' is-compared' : ''}`} key={s.id} style={{ ['--cat' as string]: s.color || categoryColor(s.category) }}>
                    <div className="scheme-bar" />
                    <span className="chip chip-cat">
                      <span className="chip-dot" style={{ background: s.color || categoryColor(s.category) }} />
                      {t(categoryKey(s.category))}
                    </span>
                    <button
                      type="button"
                      className={`cmp-toggle${inCompare ? ' is-on' : ''}`}
                      onClick={() => toggleCompare(s.id)}
                      aria-pressed={inCompare}
                      aria-label={`${inCompare ? ta('cmp.remove') : ta('cmp.add')}: ${s.shortName}`}
                      title={inCompare ? ta('cmp.remove') : ta('cmp.add')}
                    >
                      {inCompare ? <Check size={14} /> : <Scale size={14} />}
                      <span>{inCompare ? ta('cmp.selected') : ta('cmp.compare')}</span>
                    </button>
                    <h3>{s.name}</h3>
                    {elInfo && (
                      <span className={`scheme-elig-pill is-${elInfo.status}`}>
                        {elInfo.status === 'eligible' ? <CircleCheck size={13} /> : elInfo.status === 'likely' ? <CircleHelp size={13} /> : <X size={13} />}
                        {ta(elInfo.status === 'eligible' ? 'el.eligible' : elInfo.status === 'likely' ? 'el.likely' : 'el.notEligible')}
                      </span>
                    )}
                    <p className="scheme-tag">{s.tagline}</p>
                    <div className="scheme-foot">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setSchemeModal(s)}>
                        {t('home.viewDetails')}
                      </button>
                      <button
                        type="button"
                        className={`icon-btn card-track-btn${isTracked ? ' is-on' : ''}`}
                        onClick={() => void addApplication(s.id)}
                        aria-pressed={isTracked}
                        aria-label={`${isTracked ? ta('app.tracked') : ta('app.track')}: ${s.shortName}`}
                        title={isTracked ? ta('app.tracked') : ta('app.track')}
                      >
                        {isTracked ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => askAbout(s)}
                        aria-label={`${t('home.askingAbout')} ${s.shortName}`}
                        title={t('sm.ask')}
                      >
                        <MessageCircle size={17} />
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
                  );
                })}
              </div>
            )}

            {compareIds.length > 0 && (
              <div className="cmp-tray" role="region" aria-label={ta('cmp.title')}>
                <div className="cmp-tray-chips">
                  <span className="cmp-tray-label">
                    <Scale size={15} /> {ta('cmp.compare')} <em>{compareIds.length}/{COMPARE_LIMIT}</em>
                  </span>
                  {compareSchemes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="cmp-tray-chip"
                      onClick={() => toggleCompare(s.id)}
                      title={ta('cmp.remove')}
                      aria-label={`${ta('cmp.remove')}: ${s.shortName}`}
                    >
                      <span className="cmp-tray-dot" style={{ background: s.color || categoryColor(s.category) }} aria-hidden="true" />
                      {s.shortName}
                      <X size={13} />
                    </button>
                  ))}
                </div>
                <div className="cmp-tray-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCompareIds([])}>
                    {ta('cmp.clear')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setCompareOpen(true)}
                    disabled={compareIds.length < 2}
                    title={compareIds.length < 2 ? ta('cmp.needTwo') : ta('cmp.open')}
                  >
                    <Scale size={15} /> {ta('cmp.open')}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ============================ ELIGIBILITY TAB ============================ */}
        {tab === 'eligibility' && (
          <EligibilityWizard
            lang={lang}
            ta={ta}
            onAsk={(id) => {
              const s = schemes.find((x) => x.id === id);
              if (s) askAbout(s);
              else setTab('assistant');
            }}
            savedProfile={savedProfile}
            savedProfileLoaded={savedProfileLoaded}
            onSaveProfile={saveProfileHandler}
            onRemoveProfile={removeProfileHandler}
            trackedIds={trackedIds}
            onTrack={(id) => addApplication(id)}
          />
        )}

        {/* ============================ APPLICATIONS TAB ============================ */}
        {tab === 'applications' && (
          <ApplicationsTracker
            lang={lang}
            t={t}
            ta={ta}
            schemes={schemes}
            applications={applications}
            loading={appsLoading}
            onAdd={addApplication}
            onUpdate={updateApplicationHandler}
            onRemove={removeApplicationHandler}
            onOpenScheme={(s) => setSchemeModal(s)}
            onAsk={(s) => askAbout(s)}
            onGoSchemes={() => setTab('schemes')}
          />
        )}

        {/* ============================ SAVED TAB ============================ */}
        {tab === 'saved' && (
          <section className="tab-view">
            <div className="view-head">
              <span className="eyebrow">{t('home.tabSaved')}</span>
              <h2>{t('home.tabSaved')}</h2>
              <p>{t('home.emptySaved').split('.')[0]}.</p>
            </div>

            {savedLoading && saved.length === 0 ? (
              <div className="empty-panel">
                <Loader2 size={20} className="spin" />
                <p>{t('home.loadingChats')}</p>
              </div>
            ) : saved.length === 0 ? (
              <div className="empty-panel">
                <MessageSquare size={26} />
                <p>{t('home.emptySaved')}</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setTab('assistant')}>
                  <Plus size={16} /> {t('home.startChat')}
                </button>
              </div>
            ) : (
              <div className="saved-list">
                {saved.map((s) => (
                  <article className="card saved-item" key={s.id}>
                    <button type="button" className="saved-main" onClick={() => void openSaved(s.id)}>
                      <span className="saved-icon" aria-hidden="true">
                        <MessageSquare size={18} />
                      </span>
                      <span className="saved-text">
                        <strong>{s.title}</strong>
                        <span className="saved-preview">{s.preview}</span>
                        <span className="saved-meta">
                          <em>
                            <MessageSquare size={12} /> {s.messageCount}
                          </em>
                          <em>{formatDate(s.updatedAt, lang)}</em>
                          {sessionId === s.id && <em className="saved-current">●</em>}
                        </span>
                      </span>
                    </button>
                    <div className="saved-actions">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void openSaved(s.id)}>
                        {t('home.openChat')}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        onClick={() => void deleteSaved(s.id)}
                        aria-label={t('home.deleteChat')}
                        title={t('home.deleteChat')}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ============================ SETTINGS TAB ============================ */}
        {tab === 'settings' && (
          <section className="tab-view settings-view">
            <div className="view-head">
              <span className="eyebrow">{t('home.tabSettings')}</span>
              <h2>{t('home.settingsTitle')}</h2>
              <p>{t('home.settingsSub')}</p>
            </div>

            <div className="settings-grid">
              <form className="card settings-card" onSubmit={saveSettings}>
                <label className="field">
                  <span>{t('home.nameLabel')}</span>
                  <div className="input-wrap">
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      maxLength={60}
                      disabled={savingSettings}
                    />
                  </div>
                </label>

                <div className="field">
                  <span>{t('home.language')}</span>
                  <div className="lang-cards">
                    {LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        className={`lang-card${formLang === l.id ? ' is-active' : ''}`}
                        onClick={() => setFormLang(l.id)}
                        aria-pressed={formLang === l.id}
                      >
                        <strong>{l.label}</strong>
                        <span>{l.short}</span>
                        {formLang === l.id && <Check size={15} />}
                      </button>
                    ))}
                  </div>
                  <p className="field-hint">{t('home.languageHint')}</p>
                </div>

                <label className="field">
                  <span>{t('home.whisperLang')}</span>
                  <div className="input-wrap">
                    <select
                      value={formWhisper}
                      onChange={(e) => setFormWhisper(e.target.value as 'auto' | Language)}
                      disabled={savingSettings}
                    >
                      <option value="auto">{t('home.whisperAuto')}</option>
                      {LANGS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                <div className="toggle-row">
                  <div>
                    <strong>{t('home.voiceSetting')}</strong>
                    <span>{t('home.voiceSettingHint')}</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={formVoice}
                    className={`switch${formVoice ? ' is-on' : ''}`}
                    onClick={() => setFormVoice((v) => !v)}
                  >
                    <span />
                  </button>
                </div>

                <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                  {savingSettings ? <Loader2 size={17} className="spin" /> : <Check size={17} />} {t('home.saveSettings')}
                </button>
              </form>

              <div className="card account-card">
                <h3>{t('home.account')}</h3>
                <div className="account-row">
                  <span className="avatar-lg">
                    {user.avatarUrl ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" /> : initials(user.name)}
                  </span>
                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
                <dl className="account-meta">
                  <div>
                    <dt>{t('home.provider')}</dt>
                    <dd>{user.provider === 'google' ? 'Google' : user.provider === 'google-demo' ? 'Google (demo)' : user.provider === 'guest' ? 'Guest' : 'Email & password'}</dd>
                  </div>
                  <div>
                    <dt>{t('home.joined')}</dt>
                    <dd>{new Date(user.createdAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
                  </div>
                </dl>
                <button type="button" className="btn btn-outline btn-block danger-outline" onClick={handleLogout}>
                  <LogOut size={16} /> {t('home.logout')}
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      <SchemeModal
        scheme={modalScheme}
        onClose={() => setSchemeModal(null)}
        t={t}
        ta={ta}
        onAsk={askAbout}
        onTrack={trackFromModal}
        tracked={modalScheme ? trackedIds.includes(modalScheme.id) : false}
      />

      {compareOpen && compareSchemes.length >= 2 && (
        <CompareModal
          schemes={compareSchemes}
          lang={lang}
          t={t}
          ta={ta}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
          onAsk={(s) => {
            setCompareOpen(false);
            askAbout(s);
          }}
        />
      )}
    </div>
  );
}
