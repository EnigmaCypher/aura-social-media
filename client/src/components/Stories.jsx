import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, ImagePlus, Pause, Play, Plus, Trash2, Type, X } from 'lucide-react';
import Avatar from './Avatar';
import Modal from './Modal';
import { UserName } from './ui';
import { imageError } from './Composer';
import { api } from '../lib/api';
import { timeAgo } from '../lib/time';
import { useObjectUrl } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const STORY_BACKGROUNDS = ['aurora', 'sunset', 'ocean', 'forest', 'candy', 'midnight'];
const DURATION = 5000;

const firstUnseen = (group) => Math.max(0, group.stories.findIndex((s) => !s.seen));

export default function StoriesBar() {
  const { user } = useAuth();
  const [groups, setGroups] = useState(null);
  const [viewing, setViewing] = useState(null); // index into groups
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    api.get('/stories').then((d) => setGroups(d.groups)).catch(() => setGroups([]));
  }, []);
  useEffect(load, [load]);

  const mine = groups?.find((g) => g.user.id === user.id);
  const others = groups?.filter((g) => g.user.id !== user.id) || [];
  const ordered = mine ? [mine, ...others] : others;

  const markSeen = useCallback((storyId) => {
    setGroups((gs) => gs?.map((g) => {
      const stories = g.stories.map((s) => (s.id === storyId ? { ...s, seen: true } : s));
      return { ...g, stories, allSeen: stories.every((s) => s.seen) };
    }));
  }, []);

  const removeStory = useCallback((storyId) => {
    setGroups((gs) => gs
      ?.map((g) => ({ ...g, stories: g.stories.filter((s) => s.id !== storyId) }))
      .filter((g) => g.stories.length));
  }, []);

  return (
    <section className="stories-bar" aria-label="Stories">
      <div className="stories-track">
        <div className="story-item">
          <button
            type="button"
            className="story-avatar-btn"
            onClick={() => (mine ? setViewing(0) : setCreating(true))}
            aria-label={mine ? 'View your story' : 'Add to your story'}
          >
            <Avatar user={user} size={64} ring={mine ? 'seen' : undefined} />
          </button>
          <button type="button" className="story-add" onClick={() => setCreating(true)} aria-label="Add to your story">
            <Plus size={14} strokeWidth={3} />
          </button>
          <span className="story-name">Your story</span>
        </div>

        {groups === null && Array.from({ length: 5 }, (_, i) => (
          <div className="story-item" key={i} aria-hidden="true">
            <div className="sk sk-circle" style={{ width: 68, height: 68 }} />
            <div className="sk sk-line" style={{ width: 48, marginTop: 8 }} />
          </div>
        ))}

        {others.map((g) => (
          <div className="story-item" key={g.user.id}>
            <button
              type="button"
              className="story-avatar-btn"
              onClick={() => setViewing(ordered.indexOf(g))}
              aria-label={`View ${g.user.name}'s story`}
            >
              <Avatar user={g.user} size={64} ring={g.allSeen ? 'seen' : 'story'} />
            </button>
            <span className="story-name">{g.user.username}</span>
          </div>
        ))}
      </div>

      {viewing !== null && ordered[viewing] && (
        <StoryViewer
          groups={ordered}
          startIndex={viewing}
          onClose={() => setViewing(null)}
          onSeen={markSeen}
          onDeleted={removeStory}
        />
      )}
      <StoryComposer
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          load();
        }}
      />
    </section>
  );
}

function StoryViewer({ groups, startIndex, onClose, onSeen, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();
  const [gi, setGi] = useState(startIndex);
  const [si, setSi] = useState(() => firstUnseen(groups[startIndex]));
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const holdTimer = useRef(null);
  const held = useRef(false);

  const group = groups[gi];
  const story = group?.stories[si];
  const isMine = group?.user.id === user.id;

  useEffect(() => {
    if (!group || !story) onClose();
  }, [group, story, onClose]);

  const next = useCallback(() => {
    if (!group) return;
    if (si < group.stories.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) {
      setGi(gi + 1);
      setSi(firstUnseen(groups[gi + 1]));
    } else onClose();
  }, [gi, si, group, groups, onClose]);

  const prev = useCallback(() => {
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(groups[gi - 1].stories.length - 1);
    }
  }, [gi, si, groups]);

  useEffect(() => {
    if (!story) return;
    setLoaded(!story.image);
    if (!story.seen && !isMine) {
      onSeen(story.id);
      api.post(`/stories/${story.id}/view`).catch(() => {});
    }
  }, [story?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onClose]);

  useEffect(() => () => {
    if (!document.querySelector('.modal-backdrop')) document.body.classList.remove('modal-open');
  }, []);

  if (!group || !story) return null;

  const onPointerDown = () => {
    held.current = false;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      setPaused(true);
    }, 180);
  };
  const onPointerUp = (e) => {
    clearTimeout(holdTimer.current);
    if (held.current) {
      setPaused(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.3) prev();
    else next();
  };

  const remove = async () => {
    try {
      await api.del(`/stories/${story.id}`);
      toast('Story deleted', { type: 'success' });
      const wasLast = group.stories.length === 1;
      onDeleted(story.id);
      if (wasLast) onClose();
      else if (si >= group.stories.length - 1) setSi(si - 1);
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  };

  const running = !paused && loaded;

  return createPortal(
    <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`${group.user.name}'s story`}>
      <div className="story-viewer-bg" onClick={onClose} />
      <button type="button" className="story-nav prev" onClick={prev} disabled={gi === 0 && si === 0} aria-label="Previous">
        <ChevronLeft size={26} />
      </button>

      <div className="story-frame">
        <div className="story-progress">
          {group.stories.map((s, i) => (
            <div className="story-bar" key={s.id}>
              <div
                key={`${s.id}-${i === si ? 'active' : 'idle'}`}
                className={`story-bar-fill ${i < si ? 'done' : ''} ${i === si ? 'active' : ''}`}
                style={i === si ? { animationDuration: `${DURATION}ms`, animationPlayState: running ? 'running' : 'paused' } : undefined}
                onAnimationEnd={i === si ? next : undefined}
              />
            </div>
          ))}
        </div>

        <header className="story-header">
          <Link to={`/u/${group.user.username}`} className="story-user" onClick={onClose}>
            <Avatar user={group.user} size={36} />
            <UserName user={group.user} />
            <span className="story-time">{timeAgo(story.createdAt)}</span>
          </Link>
          <div className="story-controls">
            <button type="button" className="icon-btn on-dark" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'}>
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            {isMine && (
              <button type="button" className="icon-btn on-dark" onClick={remove} aria-label="Delete story">
                <Trash2 size={18} />
              </button>
            )}
            <button type="button" className="icon-btn on-dark" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </header>

        <div
          className={`story-content ${story.image ? '' : `story-bg-${story.background}`}`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={() => clearTimeout(holdTimer.current)}
        >
          {story.image && (
            <img src={story.image} alt="" draggable="false" onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
          )}
          {story.text && <p className={`story-text ${story.image ? 'over-image' : ''}`}>{story.text}</p>}
        </div>

        {isMine && (
          <div className="story-footer">
            <Eye size={16} /> {story.viewCount ?? 0} {story.viewCount === 1 ? 'view' : 'views'}
          </div>
        )}
      </div>

      <button type="button" className="story-nav next" onClick={next} aria-label="Next">
        <ChevronRight size={26} />
      </button>
    </div>,
    document.body,
  );
}

function StoryComposer({ open, onClose, onCreated }) {
  const toast = useToast();
  const [mode, setMode] = useState('text');
  const [text, setText] = useState('');
  const [background, setBackground] = useState('aurora');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const preview = useObjectUrl(file);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open) {
      setMode('text');
      setText('');
      setFile(null);
      setBackground('aurora');
    }
  }, [open]);

  const choose = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const err = imageError(f);
    if (err) return toast(err, { type: 'error' });
    setFile(f);
    setMode('photo');
  };

  const canShare = !busy && (mode === 'photo' ? !!file : text.trim().length > 0) && [...text].length <= 200;

  const share = async () => {
    if (!canShare) return;
    setBusy(true);
    const fd = new FormData();
    fd.append('text', text);
    fd.append('background', background);
    if (mode === 'photo' && file) fd.append('image', file);
    try {
      await api.post('/stories', fd);
      toast('Added to your story', { type: 'success' });
      onCreated();
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create story" width={460}>
      <div className="story-composer">
        <div className="segmented">
          <button type="button" className={mode === 'text' ? 'active' : ''} onClick={() => setMode('text')}>
            <Type size={16} /> Text
          </button>
          <button
            type="button"
            className={mode === 'photo' ? 'active' : ''}
            onClick={() => (file ? setMode('photo') : fileRef.current?.click())}
          >
            <ImagePlus size={16} /> Photo
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={choose} />
        </div>

        <div className={`story-preview ${mode === 'photo' && preview ? '' : `story-bg-${background}`}`}>
          {mode === 'photo' && preview && <img src={preview} alt="Story preview" />}
          {mode === 'photo' && !preview && (
            <button type="button" className="btn btn-glass" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={18} /> Choose a photo
            </button>
          )}
          {(mode === 'text' || text) && (
            <textarea
              className={`story-text-input ${mode === 'photo' ? 'over-image' : ''}`}
              value={text}
              maxLength={260}
              onChange={(e) => setText(e.target.value)}
              placeholder={mode === 'photo' ? 'Add a caption…' : 'Type something…'}
              aria-label="Story text"
            />
          )}
          {mode === 'photo' && preview && !text && (
            <button type="button" className="btn btn-glass btn-sm caption-btn" onClick={() => setText(' ')}>
              <Type size={16} /> Add caption
            </button>
          )}
        </div>

        {mode === 'text' && (
          <div className="swatches" role="radiogroup" aria-label="Background">
            {STORY_BACKGROUNDS.map((bg) => (
              <button
                key={bg}
                type="button"
                role="radio"
                aria-checked={background === bg}
                aria-label={bg}
                className={`swatch story-bg-${bg} ${background === bg ? 'active' : ''}`}
                onClick={() => setBackground(bg)}
              />
            ))}
          </div>
        )}

        <div className="story-composer-foot">
          <span className={`muted small ${[...text].length > 200 ? 'text-danger' : ''}`}>{[...text].length}/200</span>
          <button type="button" className="btn btn-primary" onClick={share} disabled={!canShare}>
            {busy ? 'Sharing…' : 'Share to story'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
