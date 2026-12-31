import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PYTHON_BIN = process.env.PYTHON_BIN || 'python';
const WHISPER_PROVIDER = process.env.WHISPER_PROVIDER || 'auto';
const DEMO_MODE = process.env.DEMO_MODE !== 'false';
const WHISPER_TIMEOUT_MS = Number(process.env.WHISPER_TIMEOUT_MS || 120000);

const DEMO_TRANSCRIPTS = {
  en: 'Am I eligible for the Post-Matric Scholarship?',
  hi: 'क्या मैं पोस्ट-मैट्रिक छात्रवृत्ति के लिए पात्र हूँ?',
  te: 'నేను పోస్ట్-మెట్రిక్ స్కాలర్షిప్కి అర్హుడినా?',
};

function normalizeLang(language) {
  return ['en', 'hi', 'te'].includes(language) ? language : 'en';
}

function runPythonWhisper(filePath, language) {
  return new Promise((resolve, reject) => {
    const script = path.join(__dirname, 'whisper_transcribe.py');
    const args = [script, filePath, language || 'auto'];
    const child = spawn(PYTHON_BIN, args, { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Whisper transcription timed out'));
    }, WHISPER_TIMEOUT_MS);
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(stderr.trim() || `Whisper exited with code ${code}`));
      try {
        const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
        const data = JSON.parse(lines[lines.length - 1]);
        if (!data?.text) return reject(new Error('Whisper returned an empty transcript'));
        resolve({ text: data.text, language: data.language || language || 'auto', demo: false });
      } catch (err) {
        reject(new Error(`Could not parse Whisper output: ${err.message}`));
      }
    });
  });
}

export async function transcribeAudio(filePath, language = 'auto', forceDemo = false) {
  const l = normalizeLang(language);
  let lastError = null;
  if (!forceDemo && WHISPER_PROVIDER !== 'demo') {
    try {
      return await runPythonWhisper(filePath, language);
    } catch (err) {
      lastError = err;
    }
  }
  if (!DEMO_MODE && !forceDemo) {
    const err = new Error('Whisper is not available. Install faster-whisper or set WHISPER_PROVIDER=demo for local demos.');
    err.status = 503;
    err.cause = lastError;
    throw err;
  }
  return {
    text: DEMO_TRANSCRIPTS[l] || DEMO_TRANSCRIPTS.en,
    language: l,
    demo: true,
    notice: forceDemo
      ? 'Sample voice clip used: Whisper demo transcript returned.'
      : 'Whisper is not installed, so a demo transcript was returned. Run server/whisper_transcribe.py with faster-whisper for live transcription.',
  };
}

export function getWhisperConfig() {
  return { provider: WHISPER_PROVIDER, model: process.env.WHISPER_MODEL || 'small', demoFallback: DEMO_MODE };
}
