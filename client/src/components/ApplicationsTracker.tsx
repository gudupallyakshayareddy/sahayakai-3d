import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarClock,
  CircleCheck,
  CircleHelp,
  Download,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  MessageCircle,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  APPLICATION_STATUSES,
  type ApplicationPatch,
  type ApplicationStatus,
  type Language,
  type Scheme,
  type TrackedApplication,
} from '../lib/api';
import { CATEGORIES, categoryColor } from '../lib/constants';
import type { TFunction, TKey } from '../lib/i18n';
import type { AdvKey, AdvT } from '../lib/i18n-advanced';
import { buildApplicationsSummary, downloadTextFile } from '../lib/checklist';
import { useToast } from '../context/ToastContext';

interface Props {
  lang: Language;
  t: TFunction;
  ta: AdvT;
  schemes: Scheme[];
  applications: TrackedApplication[];
  loading: boolean;
  onAdd: (schemeId: string) => Promise<boolean>;
  onUpdate: (id: string, patch: ApplicationPatch) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onOpenScheme: (scheme: Scheme) => void;
  onAsk: (scheme: Scheme) => void;
  onGoSchemes: () => void;
}

interface Draft {
  status: ApplicationStatus;
  docsDone: number[];
  applicationNumber: string;
  notes: string;
  appliedOn: string;
  reminderOn: string;
}

function localIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoPlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localIsoDate(d);
}

function sortNums(nums: number[]): number[] {
  return [...new Set(nums)].sort((a, b) => a - b);
}

function toDraft(a: TrackedApplication): Draft {
  return {
    status: a.status,
    docsDone: sortNums(a.docsDone),
    applicationNumber: a.applicationNumber || '',
    notes: a.notes || '',
    appliedOn: a.appliedOn || '',
    reminderOn: a.reminderOn || '',
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.status === b.status &&
    a.applicationNumber === b.applicationNumber &&
    a.notes === b.notes &&
    a.appliedOn === b.appliedOn &&
    a.reminderOn === b.reminderOn &&
    a.docsDone.length === b.docsDone.length &&
    a.docsDone.every((v, i) => v === b.docsDone[i])
  );
}

type ReminderKind = 'overdue' | 'today' | 'soon';

const REMINDER_META: Record<ReminderKind, { key: AdvKey; cls: string }> = {
  overdue: { key: 'app.reminderOverdue', cls: 'is-overdue' },
  today: { key: 'app.reminderToday', cls: 'is-today' },
  soon: { key: 'app.reminderSoon', cls: 'is-soon' },
};

export default function ApplicationsTracker({
  lang,
  t,
  ta,
  schemes,
  applications,
  loading,
  onAdd,
  onUpdate,
  onRemove,
  onOpenScheme,
  onAsk,
  onGoSchemes,
}: Props) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [addId, setAddId] = useState('');
  const [adding, setAdding] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Drop drafts whose application was removed elsewhere (or logged out).
  useEffect(() => {
    setDrafts((prev) => {
      const ids = new Set(applications.map((a) => a.id));
      const keys = Object.keys(prev);
      if (keys.every((k) => ids.has(k))) return prev;
      const next: Record<string, Draft> = {};
      keys.forEach((k) => {
        if (ids.has(k)) next[k] = prev[k];
      });
      return next;
    });
  }, [applications]);

  const schemeById = useMemo(() => new Map(schemes.map((s) => [s.id, s])), [schemes]);
  const availableToAdd = useMemo(
    () => schemes.filter((s) => !applications.some((a) => a.schemeId === s.id)),
    [schemes, applications]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    applications.forEach((a) => {
      map[a.status] = (map[a.status] || 0) + 1;
    });
    return map;
  }, [applications]);

  const reminders = useMemo(() => {
    const today = localIsoDate();
    const soon = isoPlusDays(7);
    return applications
      .filter(
        (a) =>
          a.reminderOn &&
          a.status !== 'approved' &&
          a.status !== 'rejected' &&
          a.reminderOn <= soon
      )
      .map((a) => ({
        app: a,
        kind: (a.reminderOn < today ? 'overdue' : a.reminderOn === today ? 'today' : 'soon') as ReminderKind,
      }))
      .sort((x, y) => x.app.reminderOn.localeCompare(y.app.reminderOn));
  }, [applications]);

  const visible = useMemo(
    () => (statusFilter === 'all' ? applications : applications.filter((a) => a.status === statusFilter)),
    [applications, statusFilter]
  );

  const getDraft = (a: TrackedApplication): Draft => drafts[a.id] ?? toDraft(a);
  const patchDraft = (a: TrackedApplication, patch: Partial<Draft>) => {
    setDrafts((prev) => ({ ...prev, [a.id]: { ...(prev[a.id] ?? toDraft(a)), ...patch } }));
  };
  const dropDraft = (id: string) => {
    setDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const schemeLabel = (a: TrackedApplication): string => {
    const s = schemeById.get(a.schemeId);
    return s ? s.shortName || s.name : a.schemeId;
  };

  const handleAdd = async () => {
    if (!addId || adding) return;
    setAdding(true);
    try {
      const ok = await onAdd(addId);
      if (ok) {
        setAddId('');
        setStatusFilter('all');
      }
    } finally {
      setAdding(false);
    }
  };

  const handleSave = async (a: TrackedApplication) => {
    const draft = getDraft(a);
    const scheme = schemeById.get(a.schemeId);
    const total = scheme?.documents.length ?? 0;
    setSavingId(a.id);
    try {
      await onUpdate(a.id, {
        status: draft.status,
        docsDone: draft.docsDone.filter((i) => i >= 0 && (total === 0 || i < total)),
        applicationNumber: draft.applicationNumber.trim().slice(0, 60),
        notes: draft.notes.trim().slice(0, 1000),
        appliedOn: draft.appliedOn,
        reminderOn: draft.reminderOn,
      });
      dropDraft(a.id);
      toast(ta('app.saveToast'), 'success');
    } catch (err) {
      toast(err instanceof Error && err.message ? err.message : ta('app.saveErr'), 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleRemove = async (a: TrackedApplication) => {
    const name = schemeById.get(a.schemeId)?.name || a.schemeId;
    if (!window.confirm(ta('app.removeConfirm', { name }))) return;
    setRemovingId(a.id);
    try {
      await onRemove(a.id);
      dropDraft(a.id);
      toast(ta('app.removedToast'), 'success');
    } catch (err) {
      toast(err instanceof Error && err.message ? err.message : ta('app.removeErr'), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const exportSummary = () => {
    if (!applications.length) return;
    downloadTextFile('sahayak-application-tracker.txt', buildApplicationsSummary(applications, schemes, ta, lang));
    toast(ta('app.exported'), 'success');
  };

  const categoryLabel = (category?: string): string => {
    if (!category) return '';
    const key = CATEGORIES.find((c) => c.id === category)?.labelKey;
    return key ? t(key as TKey) : category;
  };

  const stats: { id: 'all' | ApplicationStatus; label: string; count: number }[] = [
    { id: 'all', label: ta('app.all'), count: applications.length },
    ...APPLICATION_STATUSES.map((st) => ({
      id: st,
      label: ta(`app.status.${st}` as AdvKey),
      count: counts[st] || 0,
    })),
  ];

  return (
    <section className="tab-view trk-view" aria-labelledby="trk-title">
      <div className="view-head">
        <span className="eyebrow">
          <Briefcase size={13} /> {ta('app.title')}
        </span>
        <h2 id="trk-title">{ta('app.title')}</h2>
        <p>{ta('app.sub')}</p>
      </div>

      <div className="card trk-toolbar">
        <div className="trk-add">
          <label htmlFor="trk-add-select" className="trk-add-label">
            <Plus size={15} /> {ta('app.addLabel')}
          </label>
          <div className="trk-add-row">
            <select
              id="trk-add-select"
              className="trk-add-select"
              value={addId}
              onChange={(e) => setAddId(e.target.value)}
              disabled={adding || availableToAdd.length === 0}
            >
              <option value="">{availableToAdd.length === 0 ? ta('app.allTracked') : ta('app.addPlaceholder')}</option>
              {availableToAdd.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-outline btn-sm trk-add-btn"
              onClick={() => void handleAdd()}
              disabled={!addId || adding}
            >
              {adding ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} {ta('app.add')}
            </button>
          </div>
        </div>
        <div className="trk-toolbar-right">
          <button
            type="button"
            className="btn btn-outline btn-sm trk-export-btn"
            onClick={exportSummary}
            disabled={applications.length === 0}
          >
            <Download size={15} /> {ta('app.export')}
          </button>
          <span className="trk-not-official">
            <Info size={13} /> {ta('app.notOfficial')}
          </span>
        </div>
      </div>

      {reminders.length > 0 && (
        <section className="trk-reminders" aria-label={ta('app.remindersTitle')}>
          <h3 className="trk-reminders-title">
            <Bell size={15} /> {ta('app.remindersTitle')}
          </h3>
          <ul className="trk-reminder-list">
            {reminders.map(({ app, kind }) => {
              const meta = REMINDER_META[kind];
              return (
                <li key={app.id} className={`trk-reminder-item ${meta.cls}`}>
                  <button
                    type="button"
                    className="trk-reminder-btn"
                    onClick={() => {
                      setStatusFilter('all');
                      window.setTimeout(() => {
                        document.getElementById(`trk-${app.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 30);
                    }}
                  >
                    <span className="trk-reminder-name">{schemeLabel(app)}</span>
                    <span className="trk-reminder-date">
                      <CalendarClock size={13} /> {app.reminderOn}
                    </span>
                    <em className="trk-reminder-kind">{ta(meta.key)}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {loading && applications.length === 0 ? (
        <div className="empty-panel trk-loading">
          <Loader2 size={22} className="spin" />
          <p>{ta('app.loading')}</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="empty-panel trk-empty">
          <Briefcase size={28} />
          <h3>{ta('app.emptyTitle')}</h3>
          <p>{ta('app.emptySub')}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoSchemes}>
            <Plus size={16} /> {ta('app.browseSchemes')}
          </button>
        </div>
      ) : (
        <>
          <div className="trk-stats" role="group" aria-label={ta('app.title')}>
            {stats.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`trk-stat trk-stat-${st.id}${statusFilter === st.id ? ' is-active' : ''}`}
                data-status={st.id}
                onClick={() => setStatusFilter(st.id)}
                aria-pressed={statusFilter === st.id}
              >
                <span>{st.label}</span>
                <em>{st.count}</em>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="empty-panel trk-filter-empty">
              <Info size={18} />
              <p>{ta('app.filterEmpty')}</p>
            </div>
          ) : (
            <div className="trk-list">
              {visible.map((a) => {
                const scheme = schemeById.get(a.schemeId);
                const name = scheme?.name || a.schemeId;
                const shortName = scheme?.shortName || a.schemeId;
                const color = scheme?.color || (scheme ? categoryColor(scheme.category) : '#0f766e');
                const docs = scheme?.documents || [];
                const draft = getDraft(a);
                const dirty = !sameDraft(draft, toDraft(a));
                const isSaving = savingId === a.id;
                const isRemoving = removingId === a.id;
                const doneSet = new Set(draft.docsDone);
                const doneCount = docs.reduce((n, _, i) => n + (doneSet.has(i) ? 1 : 0), 0);
                const pct = docs.length ? Math.round((doneCount / docs.length) * 100) : 0;
                return (
                  <article
                    key={a.id}
                    id={`trk-${a.id}`}
                    className={`card trk-card${dirty ? ' is-dirty' : ''}`}
                    data-scheme-id={a.schemeId}
                    style={{ ['--cat' as string]: color }}
                  >
                    <div className="trk-card-head">
                      <div className="trk-card-title">
                        <span className="chip chip-cat">
                          <span className="chip-dot" style={{ background: color }} />
                          {categoryLabel(scheme?.category)}
                        </span>
                        <h3>{name}</h3>
                        {scheme && <p>{scheme.tagline}</p>}
                      </div>
                      <span className={`trk-status-pill is-${draft.status}`}>{ta(`app.status.${draft.status}` as AdvKey)}</span>
                    </div>

                    <p className="trk-next">
                      {draft.status === 'approved' ? <CircleCheck size={15} /> : draft.status === 'rejected' ? <Info size={15} /> : <CircleHelp size={15} />}
                      <span>{ta(`app.next.${draft.status}` as AdvKey)}</span>
                    </p>

                    <div className="trk-fields">
                      <label className="trk-field">
                        <span>{ta('app.statusLabel')}</span>
                        <select
                          className="trk-status-select"
                          value={draft.status}
                          disabled={isSaving || isRemoving}
                          onChange={(e) => {
                            const status = e.target.value as ApplicationStatus;
                            const patch: Partial<Draft> = { status };
                            if (status === 'applied' && !draft.appliedOn) patch.appliedOn = localIsoDate();
                            patchDraft(a, patch);
                          }}
                        >
                          {APPLICATION_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {ta(`app.status.${st}` as AdvKey)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="trk-field">
                        <span>{ta('app.appNumber')}</span>
                        <input
                          type="text"
                          className="trk-appnum"
                          value={draft.applicationNumber}
                          maxLength={60}
                          placeholder={ta('app.appNumberPh')}
                          disabled={isSaving || isRemoving}
                          onChange={(e) => patchDraft(a, { applicationNumber: e.target.value })}
                          autoComplete="off"
                        />
                      </label>

                      <label className="trk-field">
                        <span>{ta('app.appliedOn')}</span>
                        <input
                          type="date"
                          className="trk-applied"
                          value={draft.appliedOn}
                          disabled={isSaving || isRemoving}
                          onChange={(e) => patchDraft(a, { appliedOn: e.target.value })}
                        />
                      </label>

                      <label className="trk-field">
                        <span>{ta('app.reminderOn')}</span>
                        <input
                          type="date"
                          className="trk-reminder"
                          value={draft.reminderOn}
                          disabled={isSaving || isRemoving}
                          onChange={(e) => patchDraft(a, { reminderOn: e.target.value })}
                        />
                      </label>

                      <label className="trk-field trk-field-wide">
                        <span>{ta('app.notes')}</span>
                        <textarea
                          className="trk-notes"
                          rows={2}
                          value={draft.notes}
                          maxLength={1000}
                          placeholder={ta('app.notesPh')}
                          disabled={isSaving || isRemoving}
                          onChange={(e) => patchDraft(a, { notes: e.target.value })}
                        />
                      </label>
                    </div>

                    {docs.length > 0 && (
                      <div className="trk-docs">
                        <div className="trk-docs-head">
                          <strong>
                            <FileText size={15} /> {ta('app.docsTitle')}
                          </strong>
                          <span className="trk-docs-progress">
                            {ta('app.docsProgress', { done: doneCount, total: docs.length })}
                          </span>
                        </div>
                        <div className="trk-docs-bar" aria-hidden="true">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                        <ul className="trk-doc-list">
                          {docs.map((doc, idx) => {
                            const checked = doneSet.has(idx);
                            return (
                              <li key={idx}>
                                <label className={`trk-doc${checked ? ' is-done' : ''}`}>
                                  <input
                                    type="checkbox"
                                    className="trk-doc-check"
                                    checked={checked}
                                    disabled={isSaving || isRemoving}
                                    onChange={() => {
                                      const next = new Set(draft.docsDone);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      patchDraft(a, { docsDone: sortNums([...next]) });
                                    }}
                                  />
                                  <span>{doc}</span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    <div className="trk-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm trk-save-btn"
                        onClick={() => void handleSave(a)}
                        disabled={!dirty || isSaving || isRemoving}
                      >
                        {isSaving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
                        {isSaving ? ta('app.saving') : ta('app.save')}
                      </button>
                      {dirty && <span className="trk-unsaved">{ta('app.unsaved')}</span>}
                      {scheme && (
                        <>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => onOpenScheme(scheme)}>
                            <Info size={15} /> {t('home.viewDetails')}
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAsk(scheme)}>
                            <MessageCircle size={15} /> {ta('app.ask')}
                          </button>
                          <a
                            className="icon-btn trk-portal"
                            href={scheme.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${ta('app.openPortal')}: ${shortName}`}
                            title={ta('app.openPortal')}
                          >
                            <ExternalLink size={16} />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm trk-remove-btn"
                        onClick={() => void handleRemove(a)}
                        disabled={isSaving || isRemoving}
                      >
                        {isRemoving ? <Loader2 size={15} className="spin" /> : <Trash2 size={15} />} {ta('app.remove')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
