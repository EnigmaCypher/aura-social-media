export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Parses a positive integer id, returning null if invalid. */
export function toInt(value) {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export const str = (v) => (typeof v === 'string' ? v : '');

/** Number of user-perceived characters (code points), so emoji count as 1. */
export const charCount = (s) => [...s].length;

/** Normalises multi-line user text: trims, unifies newlines, caps blank lines. */
export function cleanMultiline(value) {
  return str(value)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Collapses whitespace for single-line fields. */
export function cleanLine(value) {
  return str(value).replace(/\s+/g, ' ').trim();
}

export function extractTags(text) {
  const tags = new Set();
  for (const m of str(text).matchAll(/#([\p{L}\p{N}_]{1,50})/gu)) {
    tags.add(m[1].toLowerCase());
    if (tags.size >= 15) break;
  }
  return [...tags];
}

export function extractMentions(text) {
  const names = new Set();
  for (const m of str(text).matchAll(/@([A-Za-z0-9_]{3,20})/g)) {
    names.add(m[1].toLowerCase());
    if (names.size >= 10) break;
  }
  return [...names];
}

/** Escapes LIKE wildcards; use with ESCAPE '\\'. */
export const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Simple in-memory rate limiter middleware (per IP + key). */
export function rateLimit({ key, max, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const id = `${key}:${req.ip}`;
    const entry = hits.get(id);
    if (!entry || entry.reset < now) {
      hits.set(id, { count: 1, reset: now + windowMs });
    } else if (++entry.count > max) {
      const wait = Math.ceil((entry.reset - now) / 60000);
      return next(new HttpError(429, `Too many attempts. Please try again in ${wait} minute${wait === 1 ? '' : 's'}.`));
    }
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    }
    next();
  };
}
