import { useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import { useClickOutside } from '../lib/hooks';

const EMOJIS = [
  '😀', '😂', '🥹', '😍', '🥰', '😎', '🤩', '😅', '🤔', '😴', '😭', '😤', '🙃', '😇', '🤗', '🫶',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '✨', '🔥', '💯', '🎉', '🙌', '👏', '👍', '🙏',
  '🌅', '🌊', '🌿', '🌸', '🌙', '☀️', '🌈', '⚡', '☕', '🍰', '🍕', '🥗', '🎧', '🎨', '📷', '📚',
  '🚀', '💡', '💻', '⌨️', '🏃', '✈️', '🏛️', '🎶', '🐶', '🐱', '👀', '💬', '📍', '🎁', '🥂', '🌍',
];

/** Button that opens a small emoji grid; calls onPick(emoji). */
export default function EmojiPicker({ onPick, placement = 'bottom', size = 20 }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, () => setOpen(false), open);

  return (
    <div className="emoji-wrap" ref={ref}>
      <button
        type="button"
        className={`icon-btn accent ${open ? 'active' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label="Add emoji"
        aria-expanded={open}
      >
        <Smile size={size} />
      </button>
      {open && (
        <div className={`emoji-popover ${placement}`} role="dialog" aria-label="Emoji picker">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="emoji-btn"
              onClick={() => onPick(e)}
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Inserts text at the textarea's cursor and restores the caret. */
export function insertAtCursor(el, value, insert) {
  const start = el ? el.selectionStart ?? value.length : value.length;
  const end = el ? el.selectionEnd ?? value.length : value.length;
  const next = value.slice(0, start) + insert + value.slice(end);
  const caret = start + insert.length;
  requestAnimationFrame(() => {
    if (!el) return;
    el.focus();
    el.setSelectionRange(caret, caret);
  });
  return next;
}
