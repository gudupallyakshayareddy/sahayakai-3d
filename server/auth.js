import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import db from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'sahayak-dev-secret-change-me-before-production';
const JWT_EXPIRES_IN = '7d';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    provider: row.provider,
    avatarUrl: row.avatar_url || null,
    preferredLanguage: row.preferred_language || 'en',
    voiceReplies: Boolean(row.voice_replies),
    whisperLanguage: row.whisper_language || 'auto',
    createdAt: row.created_at,
  };
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
}

export function createUser({ name, email, password, provider = 'password', avatarUrl = null }) {
  const id = crypto.randomUUID();
  const passwordHash = password ? bcrypt.hashSync(password, 10) : null;
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, provider, avatar_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name, email.toLowerCase(), passwordHash, provider, avatarUrl, new Date().toISOString());
  return findUserById(id);
}

export function verifyPassword(user, password) {
  if (!user?.password_hash) return false;
  return bcrypt.compareSync(password, user.password_hash);
}

export function upsertOAuthUser({ name, email, provider = 'google', avatarUrl = null }) {
  const existing = findUserByEmail(email);
  if (existing) {
    if (avatarUrl && existing.avatar_url !== avatarUrl) {
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(avatarUrl, existing.id);
      return findUserById(existing.id);
    }
    return existing;
  }
  return createUser({ name, email, password: null, provider, avatarUrl });
}

export async function verifyGoogleCredential(credential) {
  if (!GOOGLE_CLIENT_ID) {
    const err = new Error('Google Sign-In is not configured. Add GOOGLE_CLIENT_ID to .env');
    err.status = 400;
    throw err;
  }
  const client = new OAuth2Client(GOOGLE_CLIENT_ID);
  const ticket = await client.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.email || !payload.email_verified) {
    const err = new Error('Google account email is not verified');
    err.status = 401;
    throw err;
  }
  return { name: payload.name || payload.email.split('@')[0], email: payload.email, avatarUrl: payload.picture || null };
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = findUserById(decoded.sub);
    if (!user) return res.status(401).json({ error: 'Session user not found.' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}
