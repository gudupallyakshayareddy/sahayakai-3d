import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  checkEligibility,
  type Area,
  type EligibilityInput,
  type EligibilityResponse,
  type EligibilityStatus,
  type Gender,
  type Language,
  type Occupation,
} from '../lib/api';
import type { AdvKey, AdvT } from '../lib/i18n-advanced';
import { downloadTextFile } from '../lib/checklist';
import { buildEligibilityShareText, sameProfile, whatsappUrl } from '../lib/share';
import { useToast } from '../context/ToastContext';

interface Props {
  lang: Language;
  ta: AdvT;
  onAsk: (schemeId: string) => void;
  savedProfile: EligibilityInput | null;
  savedProfileLoaded: boolean;
  onSaveProfile: (profile: EligibilityInput) => Promise<boolean>;
  onRemoveProfile: () => Promise<boolean>;
  trackedIds: string[];
  onTrack: (schemeId: string) => void | Promise<boolean>;
}

interface Flags {
  epfoEsicMember: boolean;
  isTaxPayer: boolean;
  hasAadhaar: boolean;
  hasBankAccount: boolean;
  hasPuccaHouse: boolean;
  girlChildUnder10: boolean;
}

const EMPTY_FLAGS: Flags = {
  epfoEsicMember: false,
  isTaxPayer: false,
  hasAadhaar: false,
  hasBankAccount: false,
  hasPuccaHouse: false,
  girlChildUnder10: false,
};

const OCCUPATIONS: Occupation[] = ['farmer', 'student', 'worker', 'artisan', 'business', 'salaried', 'homemaker', 'retired', 'unemployed'];
const GENDERS: Gender[] = ['male', 'female', 'other'];
const AREAS: Area[] = ['rural', 'urban'];
const STEP_KEYS: AdvKey[] = ['el.step1', 'el.step2', 'el.step3', 'el.step4'];

const INCOME_CHIPS: { value: number; key: AdvKey }[] = [
  { value: 80000, key: 'el.incomeChip1' },
  { value: 175000, key: 'el.incomeChip2' },
  { value: 375000, key: 'el.incomeChip3' },
  { value: 650000, key: 'el.incomeChip4' },
  { value: 900000, key: 'el.incomeChip5' },
];

const FLAG_KEYS: { key: keyof Flags; label: AdvKey }[] = [
  { key: 'hasAadhaar', label: 'el.aadhaar' },
  { key: 'hasBankAccount', label: 'el.bank' },
  { key: 'hasPuccaHouse', label: 'el.pucca' },
  { key: 'girlChildUnder10', label: 'el.girl' },
];

const STATUS_META: Record<EligibilityStatus, { key: AdvKey; hintKey: AdvKey; cls: string }> = {
  eligible: { key: 'el.eligible', hintKey: 'el.eligibleHint', cls: 'is-eligible' },
  likely: { key: 'el.likely', hintKey: 'el.likelyHint', cls: 'is-likely' },
  not_eligible: { key: 'el.notEligible', hintKey: 'el.notEligibleHint', cls: 'is-not' },
};

function StatusIcon({ status, size = 16 }: { status: EligibilityStatus; size?: number }) {
  if (status === 'eligible') return <CircleCheck size={size} />;
  if (status === 'likely') return <CircleHelp size={size} />;
  return <CircleX size={size} />;
}

export default function EligibilityWizard({
  lang,
  ta,
  onAsk,
  savedProfile,
  savedProfileLoaded,
  onSaveProfile,
  onRemoveProfile,
  trackedIds,
  onTrack,
}: Props) {
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender>('other');
  const [occupation, setOccupation] = useState<Occupation | ''>('');
  const [area, setArea] = useState<Area>('rural');
  const [income, setIncome] = useState('');
  const [flags, setFlags] = useState<Flags>({ ...EMPTY_FLAGS });
  const [formErr, setFormErr] = useState('');

  const [result, setResult] = useState<EligibilityResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | EligibilityStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [removingProfile, setRemovingProfile] = useState(false);

  const lastInputRef = useRef<EligibilityInput | null>(null);
  const taRef = useRef(ta);
  taRef.current = ta;
  const reqSeqRef = useRef(0);
  const hydratedRef = useRef(false);
  const touchedRef = useRef(false);

  const runCheck = useCallback(async (input: EligibilityInput) => {
    const seq = ++reqSeqRef.current;
    lastInputRef.current = input;
    setLoading(true);
    setError('');
    try {
      const res = await checkEligibility(input);
      if (seq !== reqSeqRef.current) return;
      setResult(res);
      setOpenId((cur) => {
        if (cur && res.results.some((r) => r.schemeId === cur)) return cur;
        const first = res.results.find((r) => r.status === 'eligible') || res.results.find((r) => r.status === 'likely') || res.results[0];
        return first ? first.schemeId : null;
      });
    } catch {
      if (seq !== reqSeqRef.current) return;
      setError(taRef.current('el.err'));
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, []);

  // Re-run the check in the new language when the citizen switches language on the results step.
  useEffect(() => {
    const prev = lastInputRef.current;
    if (!prev || prev.language === lang) return;
    void runCheck({ ...prev, language: lang });
  }, [lang, runCheck]);

  // Opt-in saved profile: prefill the answers and jump straight to the results once on mount.
  useEffect(() => {
    if (!savedProfileLoaded || hydratedRef.current) return;
    hydratedRef.current = true;
    if (!savedProfile || touchedRef.current) return;
    setAge(String(savedProfile.age));
    setGender(savedProfile.gender);
    setOccupation(savedProfile.occupation);
    setArea(savedProfile.area);
    setIncome(String(savedProfile.annualIncome));
    setFlags({
      epfoEsicMember: savedProfile.epfoEsicMember,
      isTaxPayer: savedProfile.isTaxPayer,
      hasAadhaar: savedProfile.hasAadhaar,
      hasBankAccount: savedProfile.hasBankAccount,
      hasPuccaHouse: savedProfile.hasPuccaHouse,
      girlChildUnder10: savedProfile.girlChildUnder10,
    });
    setFormErr('');
    setError('');
    setResult(null);
    setOpenId(null);
    setFilter('all');
    setStep(3);
    void runCheck({ ...savedProfile, language: lang });
  }, [savedProfileLoaded, savedProfile, lang, runCheck]);

  const validateBasics = (): string => {
    const n = Number(age);
    if (age.trim() === '' || !Number.isInteger(n) || n < 0 || n > 120) return ta('el.ageErr');
    if (!occupation) return ta('el.occErr');
    const inc = income.trim() === '' ? 0 : Number(income);
    if (!Number.isFinite(inc) || inc < 0 || inc > 100000000) return ta('el.incomeErr');
    return '';
  };

  const next = () => {
    touchedRef.current = true;
    if (step === 0) {
      const n = Number(age);
      if (age.trim() === '' || !Number.isInteger(n) || n < 0 || n > 120) {
        setFormErr(ta('el.ageErr'));
        return;
      }
      if (!occupation) {
        setFormErr(ta('el.occErr'));
        return;
      }
      setFormErr('');
      setStep(1);
      return;
    }
    if (step === 1) {
      const inc = income.trim() === '' ? 0 : Number(income);
      if (!Number.isFinite(inc) || inc < 0 || inc > 100000000) {
        setFormErr(ta('el.incomeErr'));
        return;
      }
      setFormErr('');
      setStep(2);
    }
  };

  const back = () => {
    touchedRef.current = true;
    setFormErr('');
    setStep((s) => Math.max(0, s - 1));
  };

  const goStep = (i: number) => {
    if (i === step || i > step) return;
    touchedRef.current = true;
    setFormErr('');
    if (step === 3) {
      // Going back to edit answers invalidates the old result until it is re-submitted.
      setResult(null);
      setOpenId(null);
      setError('');
    }
    setStep(i);
  };

  const submit = () => {
    touchedRef.current = true;
    const err = validateBasics();
    if (err) {
      setFormErr(err);
      setStep(err === ta('el.incomeErr') ? 1 : 0);
      return;
    }
    const inc = income.trim() === '' ? 0 : Number(income);
    const input: EligibilityInput = {
      age: Number(age),
      gender,
      occupation: occupation as Occupation,
      annualIncome: inc,
      area,
      ...flags,
      language: lang,
    };
    setFormErr('');
    setError('');
    setResult(null);
    setOpenId(null);
    setFilter('all');
    setStep(3);
    void runCheck(input);
  };

  const changeAnswers = () => {
    touchedRef.current = true;
    setResult(null);
    setOpenId(null);
    setError('');
    setFormErr('');
    setStep(0);
  };

  const reset = () => {
    reqSeqRef.current += 1;
    lastInputRef.current = null;
    setStep(0);
    setAge('');
    setGender('other');
    setOccupation('');
    setArea('rural');
    setIncome('');
    setFlags({ ...EMPTY_FLAGS });
    setFormErr('');
    setResult(null);
    setLoading(false);
    setError('');
    setFilter('all');
    setOpenId(null);
  };

  const downloadReport = () => {
    if (!result) return;
    const line = '='.repeat(64);
    const dateStr = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const inc = income.trim() === '' ? 0 : Number(income);
    const parts: string[] = [
      `SAHAYAKAI 3D  |  ${ta('el.title').toUpperCase()}`,
      dateStr,
      line,
      '',
      `${ta('el.youSaid')}:`,
      `  ${ta('el.age')}: ${age}   |   ${ta('el.gender')}: ${ta(`el.gender.${gender}` as AdvKey)}`,
      `  ${ta('el.occupation')}: ${occupation ? ta(`el.occ.${occupation}` as AdvKey) : '-'}`,
      `  ${ta('el.area')}: ${ta(area === 'rural' ? 'el.area.rural' : 'el.area.urban')}   |   ${ta('el.income')}: ₹${inc.toLocaleString('en-IN')}`,
      '',
      `${ta('el.sumEligible')}: ${result.counts.eligible}  |  ${ta('el.sumLikely')}: ${result.counts.likely}  |  ${ta('el.sumNot')}: ${result.counts.notEligible}`,
      line,
      '',
    ];

    result.results.forEach((r) => {
      parts.push(`[${ta(STATUS_META[r.status].key).toUpperCase()}] ${r.name}`);
      parts.push(`  ${ta(STATUS_META[r.status].key)} — ${ta(STATUS_META[r.status].hintKey)}`);
      if (r.topReason) parts.push(`  ${r.topReason}`);
      parts.push(`  ${ta('el.checks')}:`);
      r.checks.forEach((c) => {
        const mark = c.ok === true ? '[✓]' : c.ok === false ? '[✗]' : '[?]';
        parts.push(`    ${mark} ${c.text}`);
      });
      if (r.status !== 'not_eligible' && r.documents.length) {
        parts.push(`  ${ta('el.docs')}:`);
        r.documents.forEach((d) => parts.push(`    [ ] ${d}`));
      }
      parts.push(`  ${ta('el.open')}: ${r.url}`, '');
    });

    parts.push(line, ta('el.disclaimer'), ta('cmp.exportNote'));
    downloadTextFile('sahayak-eligibility-report.txt', parts.join('\r\n'));
    toast(ta('el.reportDownloaded'), 'success');
  };

  const saveProfile = async () => {
    if (!currentProfile || savingProfile) return;
    setSavingProfile(true);
    try {
      const ok = await onSaveProfile(currentProfile);
      toast(ok ? ta('el.profileSavedToast') : ta('el.savedErr'), ok ? 'success' : 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const removeProfile = async () => {
    if (removingProfile) return;
    if (!window.confirm(ta('el.removeProfileConfirm'))) return;
    setRemovingProfile(true);
    try {
      const ok = await onRemoveProfile();
      toast(ok ? ta('el.profileRemovedToast') : ta('el.savedErr'), ok ? 'success' : 'error');
    } finally {
      setRemovingProfile(false);
    }
  };

  const counts = result?.counts ?? { eligible: 0, likely: 0, notEligible: 0 };
  const filtered = result ? result.results.filter((r) => filter === 'all' || r.status === filter) : [];
  const shownIncome = income.trim() === '' ? 0 : Number(income);

  const ageNum = Number(age);
  const incomeNum = income.trim() === '' ? 0 : Number(income);
  const currentProfile: EligibilityInput | null =
    age.trim() !== '' &&
    Number.isInteger(ageNum) &&
    ageNum >= 0 &&
    ageNum <= 120 &&
    occupation !== '' &&
    Number.isFinite(incomeNum) &&
    incomeNum >= 0
      ? {
          age: ageNum,
          gender,
          occupation: occupation as Occupation,
          annualIncome: incomeNum,
          area,
          ...flags,
          language: lang,
        }
      : null;
  const matchesSaved = Boolean(savedProfile && currentProfile && sameProfile(currentProfile, savedProfile));
  const shareHref = result ? whatsappUrl(buildEligibilityShareText(result, lang, ta)) : '#';

  const filters: ['all' | EligibilityStatus, string, number][] = [
    ['all', ta('el.all'), result?.results.length ?? 0],
    ['eligible', ta('el.eligible'), counts.eligible],
    ['likely', ta('el.likely'), counts.likely],
    ['not_eligible', ta('el.notEligible'), counts.notEligible],
  ];

  return (
    <section className="tab-view el-view" aria-labelledby="el-title">
      <div className="view-head">
        <span className="eyebrow">
          <ClipboardCheck size={13} /> {ta('el.title')}
        </span>
        <h2 id="el-title">{ta('el.title')}</h2>
        <p>{ta('el.sub')}</p>
      </div>

      <div className="el-shell card">
        <ol className="el-stepper" aria-label={ta('el.title')}>
          {STEP_KEYS.map((key, i) => (
            <li key={key} className={`el-step-item${i === step ? ' is-current' : ''}${i < step ? ' is-done' : ''}`}>
              <button
                type="button"
                className="el-step-btn"
                onClick={() => goStep(i)}
                disabled={i >= step}
                aria-current={i === step ? 'step' : undefined}
              >
                <span className="el-step-num" aria-hidden="true">
                  {i < step ? <Check size={14} /> : i + 1}
                </span>
                <span className="el-step-text">
                  <small>
                    {ta('el.step')} {i + 1}
                  </small>
                  <strong>{ta(key)}</strong>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="el-progress" aria-hidden="true">
          <span style={{ width: `${((step + 1) / 4) * 100}%` }} />
        </div>

        {/* ------------------------------ step 1: about you ------------------------------ */}
        {step === 0 && (
          <div className="el-panel">
            <div className="el-grid-2">
              <label className="field">
                <span>{ta('el.age')}</span>
                <div className="input-wrap">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={120}
                    value={age}
                    onChange={(e) => {
                      touchedRef.current = true;
                      setAge(e.target.value);
                      setFormErr('');
                    }}
                    placeholder={ta('el.ageHint')}
                    autoComplete="off"
                  />
                </div>
                <em className="field-hint">{ta('el.ageHint')}</em>
              </label>

              <div className="field">
                <span id="el-gender-label">{ta('el.gender')}</span>
                <div className="el-seg" role="group" aria-labelledby="el-gender-label">
                  {GENDERS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`el-seg-btn${gender === g ? ' is-active' : ''}`}
                      onClick={() => setGender(g)}
                      aria-pressed={gender === g}
                    >
                      {ta(`el.gender.${g}` as AdvKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="field">
              <span id="el-area-label">{ta('el.area')}</span>
              <div className="el-seg el-seg-wide" role="group" aria-labelledby="el-area-label">
                {AREAS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`el-seg-btn${area === a ? ' is-active' : ''}`}
                    onClick={() => setArea(a)}
                    aria-pressed={area === a}
                  >
                    {ta(a === 'rural' ? 'el.area.rural' : 'el.area.urban')}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span id="el-occ-label">{ta('el.occupation')}</span>
              <div className="el-occ-grid" role="group" aria-labelledby="el-occ-label">
                {OCCUPATIONS.map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={`el-occ${occupation === o ? ' is-active' : ''}`}
                    onClick={() => {
                      touchedRef.current = true;
                      setOccupation(o);
                      setFormErr('');
                    }}
                    aria-pressed={occupation === o}
                  >
                    <span className="el-radio" aria-hidden="true">
                      {occupation === o && <Check size={12} />}
                    </span>
                    {ta(`el.occ.${o}` as AdvKey)}
                  </button>
                ))}
              </div>
            </div>

            {formErr && (
              <p className="el-err" role="alert">
                <Info size={15} /> {formErr}
              </p>
            )}

            <div className="el-nav">
              <span className="el-privacy">
                <Lock size={13} /> {ta('el.privacy')}
              </span>
              <button type="button" className="btn btn-primary" onClick={next}>
                {ta('el.next')} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------ step 2: work & income ------------------------------ */}
        {step === 1 && (
          <div className="el-panel">
            <div className="field">
              <label htmlFor="el-income">{ta('el.income')}</label>
              <div className="input-wrap el-income-wrap">
                <span className="el-rupee" aria-hidden="true">
                  ₹
                </span>
                <input
                  id="el-income"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000000}
                  value={income}
                  onChange={(e) => {
                    touchedRef.current = true;
                    setIncome(e.target.value);
                    setFormErr('');
                  }}
                  placeholder="0"
                  autoComplete="off"
                />
              </div>
              <em className="field-hint">{ta('el.incomeHint')}</em>
              <div className="el-income-chips" role="group" aria-label={ta('el.income')}>
                {INCOME_CHIPS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`el-income-chip${Number(income) === c.value ? ' is-active' : ''}`}
                    onClick={() => {
                      setIncome(String(c.value));
                      setFormErr('');
                    }}
                    aria-pressed={Number(income) === c.value}
                  >
                    {ta(c.key)}
                  </button>
                ))}
              </div>
            </div>

            <div className="el-toggle-list">
              <div className="el-toggle-row">
                <div>
                  <strong>{ta('el.epfo')}</strong>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags.epfoEsicMember}
                  aria-label={ta('el.epfo')}
                  className={`switch${flags.epfoEsicMember ? ' is-on' : ''}`}
                  onClick={() => setFlags((f) => ({ ...f, epfoEsicMember: !f.epfoEsicMember }))}
                >
                  <span />
                </button>
              </div>
              <div className="el-toggle-row">
                <div>
                  <strong>{ta('el.tax')}</strong>
                  <span>{ta('el.taxHint')}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags.isTaxPayer}
                  aria-label={ta('el.tax')}
                  className={`switch${flags.isTaxPayer ? ' is-on' : ''}`}
                  onClick={() => setFlags((f) => ({ ...f, isTaxPayer: !f.isTaxPayer }))}
                >
                  <span />
                </button>
              </div>
            </div>

            {formErr && (
              <p className="el-err" role="alert">
                <Info size={15} /> {formErr}
              </p>
            )}

            <div className="el-nav">
              <button type="button" className="btn btn-outline" onClick={back}>
                <ArrowLeft size={16} /> {ta('el.back')}
              </button>
              <button type="button" className="btn btn-primary" onClick={next}>
                {ta('el.next')} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* --------------------------- step 3: documents & household --------------------------- */}
        {step === 2 && (
          <div className="el-panel">
            <h3 className="el-section-title">
              <FileText size={16} /> {ta('el.household')}
            </h3>
            <div className="el-toggle-list">
              {FLAG_KEYS.map((f) => (
                <div className="el-toggle-row" key={f.key}>
                  <div>
                    <strong>{ta(f.label)}</strong>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={flags[f.key]}
                    aria-label={ta(f.label)}
                    className={`switch${flags[f.key] ? ' is-on' : ''}`}
                    onClick={() => setFlags((prev) => ({ ...prev, [f.key]: !prev[f.key] }))}
                  >
                    <span />
                  </button>
                </div>
              ))}
            </div>

            <p className="el-privacy-line">
              <Lock size={14} /> {ta('el.privacy')}
            </p>

            {formErr && (
              <p className="el-err" role="alert">
                <Info size={15} /> {formErr}
              </p>
            )}

            <div className="el-nav">
              <button type="button" className="btn btn-outline" onClick={back}>
                <ArrowLeft size={16} /> {ta('el.back')}
              </button>
              <button type="button" className="btn btn-primary" onClick={submit}>
                <Sparkles size={16} /> {ta('el.check')}
              </button>
            </div>
          </div>
        )}

        {/* ---------------------------------- step 4: results ---------------------------------- */}
        {step === 3 && (
          <div className="el-panel el-results">
            {loading && !result ? (
              <div className="el-loading" role="status">
                <Loader2 size={22} className="spin" />
                <p>{ta('el.checking')}</p>
              </div>
            ) : error ? (
              <div className="el-error-panel" role="alert">
                <CircleX size={24} />
                <p>{error}</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => lastInputRef.current && void runCheck(lastInputRef.current)}>
                  {ta('el.retry')}
                </button>
              </div>
            ) : result ? (
              <>
                <div className="el-results-head">
                  <div>
                    <h3>{ta('el.results')}</h3>
                    <p className="el-summary">
                      <span className="el-sum-pill is-eligible">
                        {counts.eligible} {ta('el.sumEligible')}
                      </span>
                      <span className="el-sum-pill is-likely">
                        {counts.likely} {ta('el.sumLikely')}
                      </span>
                      <span className="el-sum-pill is-not">
                        {counts.notEligible} {ta('el.sumNot')}
                      </span>
                    </p>
                  </div>
                  <div className="el-results-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={changeAnswers}>
                      <RotateCcw size={14} /> {ta('el.again')}
                    </button>
                    <a
                      className="btn btn-outline btn-sm el-share-wa"
                      href={shareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={15} /> {ta('el.shareSummary')}
                    </a>
                    <button type="button" className="btn btn-primary btn-sm" onClick={downloadReport}>
                      <Download size={15} /> {ta('el.download')}
                    </button>
                  </div>
                </div>

                {savedProfile && matchesSaved && (
                  <div className="el-saved-banner" role="status">
                    <BookmarkCheck size={15} />
                    <span>{ta('el.savedBanner')}</span>
                  </div>
                )}

                <div className="el-saved-row">
                  {savedProfile ? (
                    <>
                      <span className="el-saved-chip">
                        <BookmarkCheck size={14} /> {ta('el.savedChip')}
                        <button
                          type="button"
                          className="el-saved-chip-x"
                          onClick={() => void removeProfile()}
                          aria-label={ta('el.removeProfile')}
                          title={ta('el.removeProfile')}
                          disabled={removingProfile}
                        >
                          {removingProfile ? <Loader2 size={12} className="spin" /> : <X size={13} />}
                        </button>
                      </span>
                      {!matchesSaved && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm el-save-profile-btn"
                          onClick={() => void saveProfile()}
                          disabled={savingProfile || !currentProfile}
                        >
                          {savingProfile ? <Loader2 size={14} className="spin" /> : <BookmarkCheck size={14} />}{' '}
                          {ta('el.updateProfile')}
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm el-save-profile-btn"
                      onClick={() => void saveProfile()}
                      disabled={savingProfile || !currentProfile}
                    >
                      {savingProfile ? <Loader2 size={14} className="spin" /> : <BookmarkPlus size={14} />}{' '}
                      {ta('el.saveProfile')}
                    </button>
                  )}
                </div>

                {loading && (
                  <div className="el-refreshing" role="status">
                    <Loader2 size={14} className="spin" /> {ta('el.checking')}
                  </div>
                )}

                <div className="el-answers" aria-label={ta('el.youSaid')}>
                  <span className="el-answers-label">{ta('el.youSaid')}:</span>
                  <span className="el-answer-chip">
                    {ta('el.age')}: {age}
                  </span>
                  <span className="el-answer-chip">{ta(`el.gender.${gender}` as AdvKey)}</span>
                  {occupation && <span className="el-answer-chip">{ta(`el.occ.${occupation}` as AdvKey)}</span>}
                  <span className="el-answer-chip">{ta(area === 'rural' ? 'el.area.rural' : 'el.area.urban')}</span>
                  <span className="el-answer-chip">₹{shownIncome.toLocaleString('en-IN')}</span>
                </div>

                <div className="el-filters filter-chips" role="group" aria-label={ta('el.results')}>
                  {filters.map(([id, label, count]) => (
                    <button
                      key={id}
                      type="button"
                      className={`filter-chip${filter === id ? ' is-active' : ''}`}
                      onClick={() => setFilter(id)}
                      aria-pressed={filter === id}
                    >
                      {label} <em className="el-count">{count}</em>
                    </button>
                  ))}
                </div>

                {filtered.length === 0 ? (
                  <div className="el-empty">
                    <Info size={18} />
                    <p>{result.results.length === 0 ? ta('el.noMatch') : ta('el.noneInFilter')}</p>
                  </div>
                ) : (
                  <ul className="el-result-list">
                    {filtered.map((r) => {
                      const meta = STATUS_META[r.status];
                      const isOpen = openId === r.schemeId;
                      return (
                        <li key={r.schemeId} className={`el-result ${meta.cls}`} style={{ ['--cat' as string]: r.color || '#36e0c2' }}>
                          <div className="el-result-top">
                            <span className="el-status">
                              <StatusIcon status={r.status} size={15} /> {ta(meta.key)}
                            </span>
                            <div className="el-result-title">
                              <h4>{r.name}</h4>
                              <p>{r.tagline}</p>
                            </div>
                          </div>

                          <p className="el-reason">
                            <Info size={14} />
                            <span>{r.topReason}</span>
                          </p>

                          <div className="el-result-actions">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setOpenId(isOpen ? null : r.schemeId)}
                              aria-expanded={isOpen}
                            >
                              {isOpen ? <EyeOff size={15} /> : <Eye size={15} />} {isOpen ? ta('el.hideDetails') : ta('el.showDetails')}
                            </button>
                            {r.status !== 'not_eligible' && (
                              <button
                                type="button"
                                className={`btn btn-outline btn-sm el-track-btn${trackedIds.includes(r.schemeId) ? ' is-on' : ''}`}
                                onClick={() => void onTrack(r.schemeId)}
                                disabled={trackedIds.includes(r.schemeId)}
                                aria-label={`${trackedIds.includes(r.schemeId) ? ta('app.tracked') : ta('app.track')}: ${r.shortName}`}
                                aria-pressed={trackedIds.includes(r.schemeId)}
                              >
                                {trackedIds.includes(r.schemeId) ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}{' '}
                                {trackedIds.includes(r.schemeId) ? ta('app.tracked') : ta('app.track')}
                              </button>
                            )}
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAsk(r.schemeId)}>
                              <MessageCircle size={15} /> {ta('el.ask')}
                            </button>
                            <a
                              className="icon-btn"
                              href={r.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${ta('el.open')}: ${r.shortName}`}
                              title={ta('el.open')}
                            >
                              <ExternalLink size={16} />
                            </a>
                          </div>

                          {isOpen && (
                            <div className="el-details">
                              <div className="el-detail-block">
                                <h5>
                                  <BadgeCheck size={14} /> {ta('el.checks')}
                                </h5>
                                <ul className="el-checks">
                                  {r.checks.map((c, i) => (
                                    <li key={i} className={c.ok === true ? 'is-ok' : c.ok === false ? 'is-no' : 'is-check'}>
                                      <span className="el-check-icon" aria-hidden="true">
                                        {c.ok === true ? <Check size={13} /> : c.ok === false ? <X size={13} /> : <CircleHelp size={13} />}
                                      </span>
                                      <span>{c.text}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              {r.status !== 'not_eligible' && r.documents.length > 0 && (
                                <div className="el-detail-block">
                                  <h5>
                                    <FileText size={14} /> {ta('el.docs')}
                                  </h5>
                                  <ul className="sm-list docs">
                                    {r.documents.map((d) => (
                                      <li key={d}>{d}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <p className="el-disclaimer">
                  <Info size={14} /> {ta('el.disclaimer')}
                </p>
              </>
            ) : null}
          </div>
        )}
      </div>

      {step !== 3 && (
        <p className="el-footnote">
          <Info size={13} /> {ta('el.disclaimer')}
        </p>
      )}
    </section>
  );
}
