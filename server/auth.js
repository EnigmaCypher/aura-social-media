import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DATA_DIR, q } from './db.js';
import { HttpError } from './utils.js';

export const COOKIE_NAME = 'aura_token';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function loadSecret() {
  if (process.env.AURA_SECRET) return process.env.AURA_SECRET;
  const file = path.join(DATA_DIR, '.secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  } catch {
    /* create below */
  }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

const SECRET = loadSecret();
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
});

export const hashPassword = (password) => bcrypt.hash(password, 10);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash);

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, SECRET, { expiresIn: '30d' });
}

/** Returns the user id stored in a token, or null. */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, SECRET);
    const id = Number(payload.sub);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function setAuthCookie(res, userId) {
  res.cookie(COOKIE_NAME, signToken(userId), { ...cookieOptions(), maxAge: MAX_AGE_MS });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

export function userFromRequest(req) {
  const id = verifyToken(req.cookies?.[COOKIE_NAME]);
  return id ? q('SELECT * FROM users WHERE id = ?').get(id) || null : null;
}

export function requireAuth(req, res, next) {
  const user = userFromRequest(req);
  if (!user) return next(new HttpError(401, 'Please sign in to continue'));
  req.user = user;
  next();
}

/** Minimal cookie header parser (used by the socket handshake). */
export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}
