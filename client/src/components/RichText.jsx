import { Fragment } from 'react';
import { Link } from 'react-router-dom';

const TOKEN = /(#[\p{L}\p{N}_]{1,50}|@[A-Za-z0-9_]{3,20}|https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/gu;
const stop = (e) => e.stopPropagation();

/** Renders text with clickable #hashtags, @mentions and links (React escapes everything else). */
export default function RichText({ text }) {
  if (!text) return null;
  const parts = text.split(TOKEN);
  return parts.map((part, i) => {
    if (!part) return null;
    if (i % 2 === 1) {
      if (part.startsWith('#')) {
        return (
          <Link key={i} to={`/tag/${encodeURIComponent(part.slice(1).toLowerCase())}`} className="rt-link" onClick={stop}>
            {part}
          </Link>
        );
      }
      if (part.startsWith('@')) {
        return (
          <Link key={i} to={`/u/${part.slice(1)}`} className="rt-link" onClick={stop}>
            {part}
          </Link>
        );
      }
      const label = part.replace(/^https?:\/\/(www\.)?/, '');
      return (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="rt-link" onClick={stop}>
          {label.length > 40 ? `${label.slice(0, 38)}…` : label}
        </a>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
