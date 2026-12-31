import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

import db from './db.js';
import {
  authRequired, publicUser, signToken, createUser, findUserByEmail, findUserById,
  verifyPassword, upsertOAuthUser, verifyGoogleCredential,
} from './auth.js';
import { CATEGORIES, SCHEMES, publicScheme } from './schemes.js';
import { computeEligibility, OCCUPATIONS, GENDERS, AREAS } from './eligibility.js';
import { answerQuestion, answerQuestionStream, getAssistantConfig } from './assistant.js';
import { transcribeAudio, getWhisperConfig } from './whisper.js';
import { checkInjection, safeRefusal } from './guard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const UPLOADS = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const app = express();
const PORT = Number(process.env.PORT || 8787);
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const DEMO_MODE = process.env.DEMO_MODE !== 'false';

app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use(
  helmet({
    // The SPA uses inline styles and optionally loads Google Identity Services, so CSP is configured at the proxy/CDN layer in production.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    // Keep Google Sign-In popups able to talk back to this window.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  })
);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ---------- rate limiting ----------
function limitHandler(message) {
  return (_req, res) => res.status(429).json({ error: message });
}
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('Too many requests. Please wait a moment and try again.'),
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('Too many authentication attempts. Please wait a few minutes and try again.'),
});
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('Too many questions at once. Please wait a moment and try again.'),
});
const transcribeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('Too many voice uploads. Please wait a moment and try again.'),
});
app.use('/api', apiLimiter);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '') || '.webm';
      cb(null, `voice-${crypto.randomUUID()}${ext.slice(0, 8)}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^(audio|video)\//.test(file.mimetype || '') || file.mimetype === 'application/octet-stream';
    cb(ok ? null : new Error('Only audio recordings are allowed.'), ok);
  },
});

// ---------- validation schemas ----------
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Enter a valid email').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(120),
});
const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Password is required') });
const chatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(2000),
  language: z.enum(['en', 'hi', 'te']).optional().default('en'),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(3000) })).max(20).optional().default([]),
});
const eligibilitySchema = z.object({
  age: z.number().int().min(0, 'Age must be between 0 and 120').max(120, 'Age must be between 0 and 120'),
  gender: z.enum(GENDERS).optional().default('other'),
  occupation: z.enum(OCCUPATIONS),
  annualIncome: z.number().min(0, 'Income cannot be negative').max(100000000).optional().default(0),
  area: z.enum(AREAS).optional().default('rural'),
  hasAadhaar: z.boolean().optional().default(false),
  hasBankAccount: z.boolean().optional().default(false),
  epfoEsicMember: z.boolean().optional().default(false),
  isTaxPayer: z.boolean().optional().default(false),
  hasPuccaHouse: z.boolean().optional().default(false),
  girlChildUnder10: z.boolean().optional().default(false),
  language: z.enum(['en', 'hi', 'te']).optional().default('en'),
});
const sessionSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().max(100).optional(),
  messages: z.array(z.object({ id: z.string().optional(), role: z.enum(['user', 'assistant']), content: z.string().max(6000), sources: z.array(z.any()).optional(), suggestions: z.array(z.string()).optional(), needsHuman: z.boolean().optional(), demo: z.boolean().optional(), blocked: z.boolean().optional(), matches: z.array(z.any()).optional() })).max(80),
  nodes: z.array(z.object({ id: z.string(), label: z.string(), group: z.string() })).max(40).optional().default([]),
});

function parseOrThrow(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const err = new Error(r.error.issues[0]?.message || 'Invalid request');
    err.status = 400;
    throw err;
  }
  return r.data;
}

function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// ---------- public config & schemes ----------
app.get('/api/config', (_req, res) => {
  res.json({
    appName: 'SahayakAI 3D',
    googleEnabled: Boolean(GOOGLE_CLIENT_ID),
    googleClientId: GOOGLE_CLIENT_ID,
    demoMode: DEMO_MODE,
    whisper: getWhisperConfig(),
    assistant: getAssistantConfig(),
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/schemes', (req, res) => {
  const raw = String(req.query.lang || 'en').toLowerCase();
  const language = raw === 'hi' || raw === 'te' ? raw : 'en';
  res.json({ categories: CATEGORIES, language, schemes: SCHEMES.map((s) => publicScheme(s, language)) });
});

// Transparent, rule-based eligibility guidance. Nothing from the request is stored.
app.post('/api/eligibility', (req, res) => {
  const body = parseOrThrow(eligibilitySchema, req.body);
  res.json(computeEligibility(body));
});

// ---------- auth ----------
app.post('/api/auth/register', authLimiter, asyncRoute(async (req, res) => {
  const { name, email, password } = parseOrThrow(registerSchema, req.body);
  if (findUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
  const user = createUser({ name, email, password, provider: 'password' });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

app.post('/api/auth/login', authLimiter, asyncRoute(async (req, res) => {
  const { email, password } = parseOrThrow(loginSchema, req.body);
  const user = findUserByEmail(email);
  if (!user) return res.status(401).json({ error: 'Email or password is incorrect.' });
  if (!user.password_hash) return res.status(400).json({ error: 'This account uses Google or guest sign-in. Continue with that option.' });
  if (!verifyPassword(user, password)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

app.post('/api/auth/google', authLimiter, asyncRoute(async (req, res) => {
  const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
  if (!credential) return res.status(400).json({ error: 'Missing Google credential.' });
  const profile = await verifyGoogleCredential(credential);
  const user = upsertOAuthUser({ ...profile, provider: 'google' });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

app.post('/api/auth/google/demo', authLimiter, asyncRoute(async (_req, res) => {
  if (GOOGLE_CLIENT_ID) return res.status(403).json({ error: 'Demo Google sign-in is disabled when real Google OAuth is configured.' });
  if (!DEMO_MODE) return res.status(403).json({ error: 'Demo mode is disabled.' });
  const user = upsertOAuthUser({
    name: 'Aarav Sharma',
    email: 'demo.google@sahayak.local',
    provider: 'google-demo',
    avatarUrl: null,
  });
  res.json({ token: signToken(user), user: publicUser(user), demo: true });
}));

app.post('/api/auth/guest', authLimiter, asyncRoute(async (_req, res) => {
  if (!DEMO_MODE) return res.status(403).json({ error: 'Guest mode is disabled.' });
  const suffix = crypto.randomBytes(2).toString('hex');
  const user = createUser({
    name: `Guest ${suffix.toUpperCase()}`,
    email: `guest_${crypto.randomUUID()}@guest.sahayak.local`,
    password: null,
    provider: 'guest',
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

app.get('/api/auth/me', authRequired, (req, res) => res.json({ user: publicUser(req.user) }));

app.patch('/api/me', authRequired, asyncRoute(async (req, res) => {
  const b = req.body || {};
  const updates = [];
  const params = [];
  if (typeof b.name === 'string' && b.name.trim().length >= 2 && b.name.trim().length <= 60) {
    updates.push('name = ?');
    params.push(b.name.trim());
  }
  if (['en', 'hi', 'te'].includes(b.preferredLanguage)) {
    updates.push('preferred_language = ?');
    params.push(b.preferredLanguage);
  }
  if (typeof b.voiceReplies === 'boolean') {
    updates.push('voice_replies = ?');
    params.push(b.voiceReplies ? 1 : 0);
  }
  if (['auto', 'en', 'hi', 'te'].includes(b.whisperLanguage)) {
    updates.push('whisper_language = ?');
    params.push(b.whisperLanguage);
  }
  if (!updates.length) return res.status(400).json({ error: 'No valid settings to update.' });
  params.push(req.user.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json({ user: publicUser(findUserById(req.user.id)) });
}));

// ---------- transcription ----------
app.post('/api/transcribe', transcribeLimiter, authRequired, upload.single('audio'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio recording was uploaded.' });
  const language = typeof req.body?.language === 'string' ? req.body.language : 'auto';
  const forceDemo = req.body?.demo === 'sample';
  try {
    const result = await transcribeAudio(req.file.path, language, forceDemo);
    res.json(result);
  } finally {
    fs.promises.unlink(req.file.path).catch(() => {});
  }
}));

// ---------- chat ----------
function blockedChatResponse(language, guard) {
  return {
    reply: safeRefusal(language),
    newNodes: [],
    suggestions: language === 'hi'
      ? ['शिक्षा योजनाएँ दिखाइए', 'स्वास्थ्य योजनाएँ दिखाइए', 'किसान योजनाएँ दिखाइए']
      : language === 'te'
        ? ['విద్యా పథకాలు చూపించండి', 'ఆరోగ్య పథకాలు చూపించండి', 'రైతు పథకాలు చూపించండి']
        : ['Show education schemes', 'Show health schemes', 'Show farmer schemes'],
    needsHuman: false,
    sources: [],
    demo: false,
    blocked: true,
    guardReason: guard.reason,
    matches: [],
  };
}

app.post('/api/chat', chatLimiter, authRequired, asyncRoute(async (req, res) => {
  const body = parseOrThrow(chatSchema, req.body);
  const language = body.language;
  const guard = checkInjection(body.message);
  if (guard.blocked) return res.json(blockedChatResponse(language, guard));
  const result = await answerQuestion({ message: body.message, language, history: body.history });
  res.json(result);
}));

// Server-Sent Events: `delta` carries incremental reply text, `done` carries the
// full Zod-validated payload (sources, nodes, suggestions, match explanations).
function writeSse(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

app.post('/api/chat/stream', chatLimiter, authRequired, asyncRoute(async (req, res) => {
  const body = parseOrThrow(chatSchema, req.body);
  const language = body.language;

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const guard = checkInjection(body.message);
  if (guard.blocked) {
    const payload = blockedChatResponse(language, guard);
    writeSse(res, 'delta', { text: payload.reply });
    writeSse(res, 'done', payload);
    res.end();
    return;
  }

  try {
    const result = await answerQuestionStream({
      message: body.message,
      language,
      history: body.history,
      onDelta: (text) => writeSse(res, 'delta', { text }),
    });
    writeSse(res, 'done', result);
  } catch (err) {
    console.error('[chat stream error]', err);
    writeSse(res, 'error', { error: 'The assistant could not finish that answer. Please try again.' });
  } finally {
    if (!res.writableEnded) res.end();
  }
}));

// ---------- saved chats ----------
app.get('/api/sessions', authRequired, (req, res) => {
  const rows = db.prepare('SELECT id, title, messages_json, created_at, updated_at FROM sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50').all(req.user.id);
  const sessions = rows.map((r) => {
    let messages = [];
    try { messages = JSON.parse(r.messages_json); } catch {}
    const firstUser = messages.find((m) => m.role === 'user');
    return {
      id: r.id,
      title: r.title,
      messageCount: messages.length,
      preview: firstUser?.content?.slice(0, 110) || 'No messages yet',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
  res.json({ sessions });
});

app.post('/api/sessions', authRequired, asyncRoute(async (req, res) => {
  const body = parseOrThrow(sessionSchema, req.body);
  const now = new Date().toISOString();
  const firstUser = body.messages.find((m) => m.role === 'user');
  const title = (body.title || firstUser?.content || 'Untitled chat').slice(0, 80);
  if (body.id) {
    const existing = db.prepare('SELECT id FROM sessions WHERE id = ? AND user_id = ?').get(body.id, req.user.id);
    if (existing) {
      db.prepare('UPDATE sessions SET title = ?, messages_json = ?, nodes_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
        .run(title, JSON.stringify(body.messages), JSON.stringify(body.nodes), now, body.id, req.user.id);
      return res.json({ id: body.id, title, updatedAt: now });
    }
  }
  const id = crypto.randomUUID();
  db.prepare('INSERT INTO sessions (id, user_id, title, messages_json, nodes_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, req.user.id, title, JSON.stringify(body.messages), JSON.stringify(body.nodes), now, now);
  res.status(201).json({ id, title, updatedAt: now });
}));

app.get('/api/sessions/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM sessions WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Saved chat not found.' });
  res.json({
    id: row.id,
    title: row.title,
    messages: JSON.parse(row.messages_json || '[]'),
    nodes: JSON.parse(row.nodes_json || '[]'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
});

app.delete('/api/sessions/:id', authRequired, (req, res) => {
  const result = db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Saved chat not found.' });
  res.json({ ok: true });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

// ---------- production static frontend ----------
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) return res.sendFile(path.join(DIST, 'index.html'));
    next();
  });
} else {
  app.get('/', (_req, res) => {
    res.type('text/plain').send('SahayakAI 3D API is running. Start the Vite dev server with `npm run dev` or build the client with `npm run build`.');
  });
}

// ---------- error handler ----------
app.use((err, _req, res, _next) => {
  const status = Number(err.status) || 500;
  if (status >= 500) console.error('[server error]', err);
  if (res.headersSent) return;
  res.status(status).json({ error: err.message || 'Something went wrong.' });
});

app.listen(PORT, () => {
  console.log(`\n  SahayakAI 3D API → http://127.0.0.1:${PORT}`);
  console.log(`  Google OAuth: ${GOOGLE_CLIENT_ID ? 'configured' : 'demo mode (add GOOGLE_CLIENT_ID for real OAuth)'}`);
  console.log(`  Demo fallbacks: ${DEMO_MODE ? 'ON' : 'OFF'} · Ollama: ${getAssistantConfig().ollamaModel}\n`);
});
