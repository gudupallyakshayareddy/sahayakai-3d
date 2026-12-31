import type { Language } from './api';
import { speechLang } from './constants';

/* ----------------------------- Recording ----------------------------- */

export interface Recorder {
  stop(): Promise<Blob>;
  cancel(): void;
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function recordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined'
  );
}

export async function beginRecording(): Promise<Recorder> {
  if (!recordingSupported()) {
    const err = new Error('recording_unsupported');
    throw err;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = pickMime();
  const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.start(250);

  const cleanup = () => {
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        /* noop */
      }
    });
  };

  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        const finish = () => {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' }));
        };
        if (recorder.state === 'inactive') return finish();
        recorder.onstop = finish;
        try {
          recorder.stop();
        } catch {
          finish();
        }
      }),
    cancel: () => {
      recorder.onstop = null;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        /* noop */
      }
      cleanup();
    },
  };
}

/** A tiny silent WAV used only for the "sample voice" demo button. */
export function makeSilentWav(seconds = 1): Blob {
  const sampleRate = 8000;
  const samples = sampleRate * seconds;
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128);
  return new Blob([buffer], { type: 'audio/wav' });
}

/* ------------------------------- Speech ------------------------------- */

function stripForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#`>]/g, '')
    .replace(/^\s*[•\-]\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let cachedVoices: SpeechSynthesisVoice[] = [];

function loadVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) cachedVoices = v;
  return cachedVoices;
}

export function initSpeech() {
  if (!speechSupported()) return;
  loadVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedVoices = window.speechSynthesis.getVoices();
    });
  } catch {
    /* noop */
  }
}

/* -------------------------- voice preferences -------------------------- */

export interface VoicePrefs {
  /** Speaking rate between 0.7 and 1.3. */
  rate: number;
  /** Preferred SpeechSynthesisVoice.voiceURI; empty string means automatic. */
  voiceURI: string;
}

const VOICE_PREFS_KEY = 'sahayak_voice_prefs';
const DEFAULT_VOICE_PREFS: VoicePrefs = { rate: 1, voiceURI: '' };

export function getVoicePrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<VoicePrefs>;
      const rate = typeof p.rate === 'number' && Number.isFinite(p.rate) ? Math.min(1.3, Math.max(0.7, p.rate)) : 1;
      return { rate, voiceURI: typeof p.voiceURI === 'string' ? p.voiceURI : '' };
    }
  } catch {
    /* storage can be blocked in private mode */
  }
  return { ...DEFAULT_VOICE_PREFS };
}

export function saveVoicePrefs(patch: Partial<VoicePrefs>): VoicePrefs {
  const next = { ...getVoicePrefs(), ...patch };
  next.rate = Math.min(1.3, Math.max(0.7, Number.isFinite(next.rate) ? next.rate : 1));
  try {
    localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

/** Voices installed on this device that can speak the given language, India-first. */
export function listVoices(lang: Language): SpeechSynthesisVoice[] {
  const prefix = speechLang(lang).split('-')[0].toLowerCase();
  return loadVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(prefix))
    .sort((a, b) => {
      const ai = /india|in\b/i.test(a.lang + ' ' + a.name) ? 0 : 1;
      const bi = /india|in\b/i.test(b.lang + ' ' + b.name) ? 0 : 1;
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name);
    });
}

/** Subscribe to the browser's asynchronous voice list updates. Returns an unsubscribe function. */
export function subscribeVoices(cb: () => void): () => void {
  if (!speechSupported()) return () => {};
  const synth = window.speechSynthesis;
  const handler = () => {
    cachedVoices = synth.getVoices();
    cb();
  };
  try {
    synth.addEventListener('voiceschanged', handler);
  } catch {
    /* older Safari */
  }
  loadVoices();
  return () => {
    try {
      synth.removeEventListener('voiceschanged', handler);
    } catch {
      /* noop */
    }
  };
}

function pickVoice(langTag: string, preferredURI = ''): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  if (!voices.length) return null;
  const prefix = langTag.split('-')[0].toLowerCase();
  if (preferredURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredURI);
    if (chosen && chosen.lang.toLowerCase().startsWith(prefix)) return chosen;
  }
  const exact = voices.find((v) => v.lang.toLowerCase() === langTag.toLowerCase());
  if (exact) return exact;
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (sameLang.length) {
    return sameLang.find((v) => /india|in\b/i.test(v.lang + ' ' + v.name)) || sameLang[0];
  }
  return null;
}

/** Splits a reply into sentence-sized pieces so long answers are read out fully on every browser. */
function chunkSpeech(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?।]+[.!?।]*/g) || [text];
  const chunks: string[] = [];
  let current = '';
  const push = () => {
    const t = current.trim();
    if (t) chunks.push(t);
    current = '';
  };
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > max) {
      push();
      let rest = sentence;
      while (rest.length > max) {
        let cut = rest.lastIndexOf(' ', max);
        if (cut < max * 0.5) cut = max;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) chunks.push(rest);
      continue;
    }
    if (`${current} ${sentence}`.trim().length > max) push();
    current = `${current} ${sentence}`.trim();
  }
  push();
  return chunks;
}

let speakSeq = 0;

/**
 * Speaks the given text aloud using the saved voice + speed preferences.
 * Long replies are read sentence-by-sentence so browsers never cut them off.
 * Resolves when speech finishes, is stopped, or when speech is disabled/unsupported.
 */
export function speak(text: string, lang: Language, enabled: boolean, opts: Partial<VoicePrefs> = {}): Promise<void> {
  if (!enabled || !speechSupported()) return Promise.resolve();
  const clean = stripForSpeech(text).slice(0, 2600);
  if (!clean) return Promise.resolve();
  const prefs = { ...getVoicePrefs(), ...opts };
  const chunks = chunkSpeech(clean);
  if (!chunks.length) return Promise.resolve();
  const seq = ++speakSeq;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
  return new Promise((resolve) => {
    let index = 0;
    let done = false;
    const timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.length = 0;
    };
    const finish = () => {
      if (done) return;
      done = true;
      clearTimers();
      resolve();
    };
    const next = () => {
      if (done) return;
      if (seq !== speakSeq || index >= chunks.length) {
        finish();
        return;
      }
      const chunk = chunks[index++];
      try {
        const utterance = new SpeechSynthesisUtterance(chunk);
        const tag = speechLang(lang);
        const voice = pickVoice(tag, prefs.voiceURI);
        if (voice) utterance.voice = voice;
        utterance.lang = tag;
        utterance.rate = prefs.rate;
        utterance.pitch = 1;
        let started = false;
        let chunkDone = false;
        const after = () => {
          if (chunkDone) return;
          chunkDone = true;
          clearTimers();
          if (seq !== speakSeq) finish();
          else next();
        };
        utterance.onstart = () => {
          started = true;
        };
        utterance.onend = after;
        utterance.onerror = after;
        // Some environments (no installed voices, blocked autoplay) silently
        // refuse to speak — don't leave the UI stuck in "speaking".
        timers.push(
          window.setTimeout(() => {
            if (seq !== speakSeq || !started) finish();
          }, 1200)
        );
        // Safety net for browsers that never fire onend after starting.
        timers.push(
          window.setTimeout(() => {
            if (chunkDone) return;
            try {
              window.speechSynthesis.cancel();
            } catch {
              /* noop */
            }
            after();
          }, 6000 + chunk.length * 140)
        );
        window.speechSynthesis.speak(utterance);
      } catch {
        finish();
      }
    };
    next();
  });
}

export function stopSpeaking() {
  speakSeq += 1;
  if (!speechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}
