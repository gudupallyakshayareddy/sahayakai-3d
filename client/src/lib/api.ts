export type Language = 'en' | 'hi' | 'te';

export interface User {
  id: string;
  name: string;
  email: string;
  provider: string;
  avatarUrl: string | null;
  preferredLanguage: Language;
  voiceReplies: boolean;
  whisperLanguage: 'auto' | Language;
  createdAt: string;
}

export interface Scheme {
  id: string;
  name: string;
  shortName: string;
  category: string;
  tagline: string;
  summary: string;
  benefits: string;
  eligibility: string[];
  documents: string[];
  steps: string[];
  url: string;
  color: string;
  lastReviewed: string;
  language?: Language;
}

export interface MatchExplanation {
  schemeId: string;
  shortName: string;
  category: string;
  color?: string;
  score: number;
  matchedTerms: string[];
  matchedFields: string[];
}

export interface Source {
  title: string;
  url: string;
  note: string;
}

export interface GraphNode {
  id: string;
  label: string;
  group: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  suggestions?: string[];
  needsHuman?: boolean;
  demo?: boolean;
  blocked?: boolean;
  matches?: MatchExplanation[];
  /** True while tokens are still arriving from /api/chat/stream. */
  streaming?: boolean;
}

export interface ChatResponse {
  reply: string;
  newNodes: GraphNode[];
  suggestions: string[];
  needsHuman: boolean;
  sources: Source[];
  demo: boolean;
  blocked?: boolean;
  guardReason?: string;
  matches?: MatchExplanation[];
}

export interface AppConfig {
  appName: string;
  googleEnabled: boolean;
  googleClientId: string;
  demoMode: boolean;
  whisper: { provider: string; model: string; demoFallback: boolean };
  assistant: { ollamaUrl: string; ollamaModel: string; demoMode: boolean };
}

export type Occupation =
  | 'farmer'
  | 'student'
  | 'worker'
  | 'artisan'
  | 'business'
  | 'salaried'
  | 'homemaker'
  | 'retired'
  | 'unemployed';

export type Gender = 'male' | 'female' | 'other';
export type Area = 'rural' | 'urban';
export type EligibilityStatus = 'eligible' | 'likely' | 'not_eligible';

export interface EligibilityInput {
  age: number;
  gender: Gender;
  occupation: Occupation;
  annualIncome: number;
  area: Area;
  hasAadhaar: boolean;
  hasBankAccount: boolean;
  epfoEsicMember: boolean;
  isTaxPayer: boolean;
  hasPuccaHouse: boolean;
  girlChildUnder10: boolean;
  language: Language;
}

export interface EligibilityCheck {
  /** true = rule met, false = rule not met, null = needs manual verification. */
  ok: boolean | null;
  text: string;
}

export interface EligibilityResult {
  schemeId: string;
  name: string;
  shortName: string;
  category: string;
  color: string;
  tagline: string;
  documents: string[];
  url: string;
  lastReviewed: string;
  status: EligibilityStatus;
  checks: EligibilityCheck[];
  topReason: string;
  reasonLine: string;
}

export interface EligibilityResponse {
  language: Language;
  counts: { eligible: number; likely: number; notEligible: number };
  results: EligibilityResult[];
}

export interface SavedSessionSummary {
  id: string;
  title: string;
  messageCount: number;
  preview: string;
  createdAt: string;
  updatedAt: string;
}

export type ApplicationStatus = 'interested' | 'documents_ready' | 'applied' | 'under_review' | 'approved' | 'rejected';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'interested',
  'documents_ready',
  'applied',
  'under_review',
  'approved',
  'rejected',
];

/** A personal tracker entry. It is only a private checklist — not a government submission. */
export interface TrackedApplication {
  id: string;
  schemeId: string;
  status: ApplicationStatus;
  docsDone: number[];
  applicationNumber: string;
  notes: string;
  appliedOn: string;
  reminderOn: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationPatch {
  status?: ApplicationStatus;
  docsDone?: number[];
  applicationNumber?: string;
  notes?: string;
  appliedOn?: string;
  reminderOn?: string;
}

export type FeedbackRating = 1 | -1;

const TOKEN_KEY = 'sahayak_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage can be blocked in private mode */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function handle<T>(res: Response): Promise<T> {
  let data: any = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && getToken()) {
      window.dispatchEvent(new CustomEvent('sahayak:auth-expired'));
    }
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`/api${path}`, { ...options, headers });
  return handle<T>(res);
}

export async function apiForm<T>(path: string, form: FormData): Promise<T> {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`/api${path}`, { method: 'POST', headers, body: form });
  return handle<T>(res);
}

export async function apiPublic<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`/api${path}`, { ...options, headers });
  return handle<T>(res);
}

export async function fetchSchemes(lang: Language): Promise<Scheme[]> {
  const r = await apiPublic<{ schemes: Scheme[] }>(`/schemes?lang=${encodeURIComponent(lang)}`);
  return r.schemes || [];
}

/** Rule-based eligibility guidance. Public and stateless: nothing is stored server-side. */
export async function checkEligibility(input: EligibilityInput): Promise<EligibilityResponse> {
  return apiPublic<EligibilityResponse>('/eligibility', { method: 'POST', body: JSON.stringify(input) });
}

export interface ChatStreamInput {
  message: string;
  language: Language;
  history: { role: 'user' | 'assistant'; content: string }[];
}

/**
 * Consumes the SSE stream from POST /api/chat/stream.
 * `delta` events update the text live; the final `done` event carries the
 * complete, server-validated ChatResponse (sources, nodes, matches, demo flag).
 */
export async function streamChat(
  body: ChatStreamInput,
  opts: { onDelta: (text: string) => void; signal?: AbortSignal }
): Promise<ChatResponse> {
  const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' });
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!res.ok) return handle<ChatResponse>(res);
  if (!res.body) throw new ApiError('Streaming is not supported in this browser.', 0);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const state: { done: ChatResponse | null; error: string | null } = { done: null, error: null };

  const dispatch = (block: string) => {
    let event = 'message';
    const dataLines: string[] = [];
    for (const rawLine of block.split(/\r?\n/)) {
      if (rawLine.startsWith('event:')) event = rawLine.slice(6).trim();
      else if (rawLine.startsWith('data:')) dataLines.push(rawLine.slice(5).trimStart());
    }
    if (!dataLines.length) return;
    let data: any;
    try {
      data = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    if (event === 'delta' && typeof data?.text === 'string') opts.onDelta(data.text);
    else if (event === 'done') state.done = data as ChatResponse;
    else if (event === 'error') state.error = typeof data?.error === 'string' ? data.error : 'The assistant stream failed.';
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let idx;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      dispatch(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 2);
    }
  }
  buffer += decoder.decode().replace(/\r\n/g, '\n');
  if (buffer.trim()) dispatch(buffer);

  if (state.error) throw new ApiError(state.error, 502);
  if (!state.done) throw new ApiError('The stream ended before the answer was complete.', 502);
  return state.done;
}

/* ------------------- saved eligibility profile (opt-in) ------------------- */

export async function getEligibilityProfile(): Promise<{ profile: EligibilityInput | null; updatedAt: string | null }> {
  return api('/eligibility/profile');
}

export async function saveEligibilityProfile(profile: EligibilityInput): Promise<{ profile: EligibilityInput; updatedAt: string }> {
  return api('/eligibility/profile', { method: 'PUT', body: JSON.stringify(profile) });
}

export async function deleteEligibilityProfile(): Promise<{ ok: boolean }> {
  return api('/eligibility/profile', { method: 'DELETE' });
}

/* ---------------------------- application tracker ---------------------------- */

export async function listApplications(): Promise<TrackedApplication[]> {
  const r = await api<{ applications: TrackedApplication[] }>('/applications');
  return r.applications || [];
}

export async function createApplication(schemeId: string): Promise<{ application: TrackedApplication; existed: boolean }> {
  return api('/applications', { method: 'POST', body: JSON.stringify({ schemeId }) });
}

export async function updateApplication(id: string, patch: ApplicationPatch): Promise<{ application: TrackedApplication }> {
  return api(`/applications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function deleteApplication(id: string): Promise<{ ok: boolean }> {
  return api(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* ------------------------------- answer feedback ------------------------------- */

export async function listFeedback(): Promise<{ feedback: { messageId: string; rating: FeedbackRating }[] }> {
  return api('/feedback');
}

export async function sendFeedback(body: {
  messageId: string;
  rating: 1 | -1 | 0;
  query?: string;
  reply?: string;
}): Promise<{ ok: boolean; rating: number }> {
  return api('/feedback', { method: 'POST', body: JSON.stringify(body) });
}
