import { Router } from 'express';
import { q } from '../db.js';
import {
  checkPassword,
  clearAuthCookie,
  hashPassword,
  setAuthCookie,
  userFromRequest,
} from '../auth.js';
import { selfUser } from '../serializers.js';
import { HttpError, cleanLine, rateLimit, str } from '../utils.js';

const router = Router();

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESERVED = new Set([
  'admin', 'administrator', 'api', 'aura', 'explore', 'settings', 'messages', 'notifications',
  'login', 'logout', 'register', 'signup', 'home', 'bookmarks', 'support', 'help', 'root', 'system',
]);

// Used so a login for an unknown user takes as long as a real check.
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.Qy1L3yYb4xB2nGQ7hJb6m5w3h6Iu';

router.get('/me', (req, res) => {
  const user = userFromRequest(req);
  // `demo` tells the sign-in page whether the seeded demo account exists.
  const demo = !!q("SELECT 1 FROM users WHERE email = 'alex@aura.demo'").get();
  res.json({ user: user ? selfUser(user) : null, demo });
});

router.post(
  '/register',
  rateLimit({ key: 'register', max: 15, windowMs: 15 * 60 * 1000 }),
  async (req, res) => {
    const body = req.body || {};
    const name = cleanLine(body.name);
    const username = cleanLine(body.username).replace(/^@/, '');
    const email = cleanLine(body.email).toLowerCase();
    const password = str(body.password);

    if (!name || name.length > 50) throw new HttpError(400, 'Please enter your name (up to 50 characters)');
    if (!USERNAME_RE.test(username)) {
      throw new HttpError(400, 'Username must be 3–20 characters using letters, numbers or underscores');
    }
    if (RESERVED.has(username.toLowerCase())) throw new HttpError(409, 'That username is not available');
    if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'Please enter a valid email address');
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
    if (password.length > 128) throw new HttpError(400, 'Password is too long');
    if (q('SELECT 1 FROM users WHERE username = ?').get(username)) {
      throw new HttpError(409, 'That username is already taken');
    }
    if (q('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists');
    }

    const hash = await hashPassword(password);
    let id;
    try {
      const result = q(
        'INSERT INTO users (username, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(username, email, name, hash, Date.now());
      id = Number(result.lastInsertRowid);
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) throw new HttpError(409, 'That username or email is already in use');
      throw err;
    }

    setAuthCookie(res, id);
    res.status(201).json({ user: selfUser(q('SELECT * FROM users WHERE id = ?').get(id)) });
  },
);

router.post(
  '/login',
  rateLimit({ key: 'login', max: 30, windowMs: 15 * 60 * 1000 }),
  async (req, res) => {
    const body = req.body || {};
    const login = cleanLine(body.login).replace(/^@/, '');
    const password = str(body.password);
    if (!login || !password) throw new HttpError(400, 'Enter your username or email and password');

    const user = q('SELECT * FROM users WHERE username = ? OR email = ?').get(login, login.toLowerCase());
    const ok = await checkPassword(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Incorrect username/email or password');

    setAuthCookie(res, user.id);
    res.json({ user: selfUser(user) });
  },
);

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

export default router;
