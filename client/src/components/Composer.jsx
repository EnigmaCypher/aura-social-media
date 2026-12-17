import { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import Avatar from './Avatar';
import EmojiPicker, { insertAtCursor } from './EmojiPicker';
import { api } from '../lib/api';
import { useAutosize, useObjectUrl } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const POST_MAX = 500;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_BYTES = 8 * 1024 * 1024;

/** Validates an image chosen by the user; returns an error message or null. */
export function imageError(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Please choose a JPG, PNG, GIF or WEBP image';
  if (file.size > MAX_BYTES) return 'Images must be smaller than 8 MB';
  return null;
}

function CharRing({ count, max }) {
  const remaining = max - count;
  const r = 10;
  const c = 2 * Math.PI * r;
  const pct = Math.min(count / max, 1);
  const state = remaining < 0 ? 'over' : remaining <= 20 ? 'warn' : '';
  if (count === 0) return null;
  return (
    <div className={`char-ring ${state}`} title={`${remaining} characters remaining`}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle cx="13" cy="13" r={r} className="track" />
        <circle cx="13" cy="13" r={r} className="bar" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      {remaining <= 20 && <span>{remaining}</span>}
    </div>
  );
}

export default function Composer({ onPosted, autoFocus = false, placeholder = 'What’s happening?', variant = 'card' }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const preview = useObjectUrl(file);
  const textRef = useRef(null);
  const fileRef = useRef(null);
  useAutosize(textRef, text, 360);

  const count = [...text].length;
  const canPost = (text.trim().length > 0 || !!file) && count <= POST_MAX && !busy;

  const chooseFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const err = imageError(f);
    if (err) return toast(err, { type: 'error' });
    setFile(f);
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (!canPost) return;
    setBusy(true);
    const fd = new FormData();
    fd.append('content', text);
    if (file) fd.append('image', file);
    try {
      const { post } = await api.post('/posts', fd);
      setText('');
      setFile(null);
      toast('Your post is live ✨', { type: 'success' });
      onPosted?.(post);
      window.dispatchEvent(new CustomEvent('aura:post-created', { detail: post }));
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={`composer composer-${variant} ${focused || text || file ? 'expanded' : ''}`} onSubmit={submit}>
      <Avatar user={user} size={46} />
      <div className="composer-body">
        <textarea
          ref={textRef}
          value={text}
          rows={1}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label="Write a post"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
          }}
        />
        {preview && (
          <div className="composer-preview">
            <img src={preview} alt="Selected" />
            <button type="button" className="icon-btn remove-media" onClick={() => setFile(null)} aria-label="Remove image">
              <X size={18} />
            </button>
          </div>
        )}
        <div className="composer-bar">
          <div className="composer-tools">
            <button type="button" className="icon-btn accent" onClick={() => fileRef.current?.click()} aria-label="Add photo">
              <ImagePlus size={20} />
            </button>
            <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={chooseFile} />
            <EmojiPicker onPick={(emoji) => setText((t) => insertAtCursor(textRef.current, t, emoji))} />
          </div>
          <div className="composer-submit">
            <CharRing count={count} max={POST_MAX} />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!canPost}>
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
