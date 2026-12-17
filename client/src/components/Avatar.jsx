import { useEffect, useState } from 'react';

const GRADIENTS = [
  ['#8b5cf6', '#ec4899'],
  ['#06b6d4', '#6366f1'],
  ['#f59e0b', '#ef4444'],
  ['#10b981', '#0ea5e9'],
  ['#ec4899', '#f97316'],
  ['#6366f1', '#a855f7'],
  ['#14b8a6', '#84cc16'],
  ['#f43f5e', '#8b5cf6'],
];

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = [...parts[0]][0] || '';
  const last = parts.length > 1 ? [...parts[parts.length - 1]][0] || '' : '';
  return (first + last).toUpperCase();
}

/**
 * Round avatar. Falls back to a gradient with initials.
 * ring: 'story' (unseen stories) | 'seen' | undefined
 */
export default function Avatar({ user, size = 44, online = false, ring, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [user?.avatar]);

  const key = user?.username || user?.name || '?';
  const [a, b] = GRADIENTS[hash(key) % GRADIENTS.length];
  const src = user?.avatar && !failed ? user.avatar : null;

  return (
    <span
      className={`avatar ${ring ? `avatar-ring ring-${ring}` : ''} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.38) }}
    >
      <span className="avatar-inner">
        {src ? (
          <img src={src} alt="" loading="lazy" draggable="false" onError={() => setFailed(true)} />
        ) : (
          <span className="avatar-fallback" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
            {initials(user?.name)}
          </span>
        )}
      </span>
      {online && <span className="online-dot" style={{ width: Math.max(10, size * 0.26), height: Math.max(10, size * 0.26) }} />}
    </span>
  );
}
