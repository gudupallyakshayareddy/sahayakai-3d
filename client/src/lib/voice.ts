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

function pickVoice(langTag: string): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  if (!voices.length) return null;
  const exact = voices.find((v) => v.lang.toLowerCase() === langTag.toLowerCase());
  if (exact) return exact;
  const prefix = langTag.split('-')[0].toLowerCase();
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (sameLang.length) {
    return sameLang.find((v) => /india|in\b/i.test(v.lang + ' ' + v.name)) || sameLang[0];
  }
  return null;
}

/**
 * Speaks the given text aloud. Resolves when speech finishes (or immediately
 * when disabled / unsupported). Falls back to the default voice if the
 * requested language has no installed voice.
 */
export function speak(text: string, lang: Language, enabled: boolean): Promise<void> {
  if (!enabled || !speechSupported()) return Promise.resolve();
  const clean = stripForSpeech(text).slice(0, 900);
  if (!clean) return Promise.resolve();
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
  return new Promise((resolve) => {
    try {
      const utterance = new SpeechSynthesisUtterance(clean);
      const tag = speechLang(lang);
      const voice = pickVoice(tag);
      if (voice) utterance.voice = voice;
      utterance.lang = tag;
      utterance.rate = lang === 'en' ? 1 : 0.95;
      utterance.pitch = 1;
      let done = false;
      let started = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      utterance.onstart = () => {
        started = true;
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      // Safety net: some browsers never fire onend.
      window.setTimeout(finish, Math.min(30000, 2500 + clean.length * 70));
      window.speechSynthesis.speak(utterance);
      // Some environments (no installed voices, blocked autoplay) silently
      // refuse to speak. Don't leave the UI stuck in "speaking" when that happens.
      window.setTimeout(() => {
        const synth = window.speechSynthesis;
        if (!started && !synth.speaking && !synth.pending) finish();
      }, 700);
    } catch {
      resolve();
    }
  });
}

export function stopSpeaking() {
  if (!speechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}
