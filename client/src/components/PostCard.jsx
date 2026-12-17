import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Ellipsis, Heart, Link2, MessageCircle, Send, Trash2, UserRound } from 'lucide-react';
import Avatar from './Avatar';
import Lightbox from './Lightbox';
import Modal from './Modal';
import RichText from './RichText';
import { UserName } from './ui';
import { api } from '../lib/api';
import { compactNumber, fullDate, timeAgo } from '../lib/time';
import { useClickOutside, useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

const INTERACTIVE = 'a, button, input, textarea, label, video, [data-no-open]';

export default function PostCard({ post: initial, onDeleted, onChange, detail = false }) {
  const [post, setPost] = useState(initial);
  useEffect(() => setPost(initial), [initial]);
  // Let a parent that owns the post (e.g. the post page) keep in sync with likes/bookmarks.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    if (post !== initial) onChangeRef.current?.(post);
  }, [post]); // eslint-disable-line react-hooks/exhaustive-deps

  const { user: me } = useAuth();
  const { isOnline } = useRealtime();
  const toast = useToast();
  const navigate = useNavigate();
  const now = useNow();

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [burst, setBurst] = useState(false);
  const [pop, setPop] = useState(false);
  const busy = useRef({ like: false, bookmark: false });
  const menuRef = useRef(null);
  const clickTimer = useRef(null);
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const a = post.author;
  const isMine = me?.id === a.id;
  const link = `/post/${post.id}`;

  const setLiked = useCallback(async (liked) => {
    if (busy.current.like) return;
    busy.current.like = true;
    setPost((p) => ({ ...p, liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }));
    if (liked) {
      setPop(true);
      setTimeout(() => setPop(false), 450);
    }
    try {
      const d = liked ? await api.post(`/posts/${post.id}/like`) : await api.del(`/posts/${post.id}/like`);
      setPost((p) => ({ ...p, liked: d.liked, likeCount: d.likeCount }));
    } catch (err) {
      setPost((p) => ({ ...p, liked: !liked, likeCount: Math.max(0, p.likeCount + (liked ? -1 : 1)) }));
      toast(err.message, { type: 'error' });
    } finally {
      busy.current.like = false;
    }
  }, [post.id, toast]);

  const toggleBookmark = async () => {
    if (busy.current.bookmark) return;
    busy.current.bookmark = true;
    const next = !post.bookmarked;
    setPost((p) => ({ ...p, bookmarked: next }));
    try {
      if (next) await api.post(`/posts/${post.id}/bookmark`);
      else await api.del(`/posts/${post.id}/bookmark`);
      toast(next ? 'Saved to your bookmarks' : 'Removed from bookmarks', { type: 'success', duration: 2200 });
    } catch (err) {
      setPost((p) => ({ ...p, bookmarked: !next }));
      toast(err.message, { type: 'error' });
    } finally {
      busy.current.bookmark = false;
    }
  };

  const share = async () => {
    const url = `${window.location.origin}${link}`;
    const ok = await copyText(url);
    toast(ok ? 'Link copied to clipboard' : 'Couldn’t copy the link', { type: ok ? 'success' : 'error', duration: 2200 });
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await api.del(`/posts/${post.id}`);
      setConfirmOpen(false);
      toast('Your post was deleted', { type: 'success' });
      onDeleted?.(post.id);
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const openPost = (e) => {
    // Ignore clicks from portals (modals/lightbox) and interactive children.
    if (detail || !e.currentTarget.contains(e.target) || e.target.closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    navigate(link);
  };

  // Single click opens the image, double click likes it.
  const onImageClick = (e) => {
    e.stopPropagation();
    clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => setLightbox(true), 230);
  };
  const onImageDoubleClick = (e) => {
    e.stopPropagation();
    clearTimeout(clickTimer.current);
    setBurst(true);
    setTimeout(() => setBurst(false), 800);
    if (!post.liked) setLiked(true);
  };

  return (
    <article className={`post-card ${detail ? 'detail' : 'clickable'}`} onClick={openPost}>
      <div className="post-head">
        <Link to={`/u/${a.username}`} className="post-avatar">
          <Avatar user={a} size={detail ? 50 : 46} online={isOnline(a.id)} />
        </Link>
        <div className="post-meta">
          <Link to={`/u/${a.username}`} className="post-author">
            <UserName user={a} />
          </Link>
          <div className="post-sub">
            <span>@{a.username}</span>
            <span className="dot">·</span>
            <Link to={link} className="post-time" title={fullDate(post.createdAt)}>
              {timeAgo(post.createdAt, now)}
            </Link>
          </div>
        </div>
        <div className="menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="icon-btn"
            aria-label="More options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Ellipsis size={20} />
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); share(); }}>
                <Link2 size={18} /> Copy link
              </button>
              {!isMine && (
                <button type="button" role="menuitem" onClick={() => navigate(`/u/${a.username}`)}>
                  <UserRound size={18} /> View @{a.username}
                </button>
              )}
              {isMine && (
                <button type="button" role="menuitem" className="danger" onClick={() => { setMenuOpen(false); setConfirmOpen(true); }}>
                  <Trash2 size={18} /> Delete post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {post.content && (
        <p className="post-text">
          <RichText text={post.content} />
        </p>
      )}

      {post.image && (
        <div className="post-media" data-no-open onClick={onImageClick} onDoubleClick={onImageDoubleClick}>
          <img src={post.image} alt={`Photo shared by ${a.name}`} loading="lazy" draggable="false" />
          {burst && <Heart className="heart-burst" size={96} fill="currentColor" />}
        </div>
      )}

      {detail && <div className="post-fulldate">{fullDate(post.createdAt)}</div>}

      <div className="post-actions">
        <button
          type="button"
          className={`action action-like ${post.liked ? 'active' : ''} ${pop ? 'pop' : ''}`}
          onClick={() => setLiked(!post.liked)}
          aria-pressed={post.liked}
          aria-label={post.liked ? 'Unlike' : 'Like'}
        >
          <Heart size={20} fill={post.liked ? 'currentColor' : 'none'} />
          <span>{compactNumber(post.likeCount)}</span>
        </button>
        <button
          type="button"
          className="action action-comment"
          onClick={() => navigate(link, { state: { focusComment: true } })}
          aria-label="Comment"
        >
          <MessageCircle size={20} />
          <span>{compactNumber(post.commentCount)}</span>
        </button>
        <button type="button" className="action action-share" onClick={share} aria-label="Share">
          <Send size={19} />
        </button>
        <span className="spacer" />
        <button
          type="button"
          className={`action action-bookmark ${post.bookmarked ? 'active' : ''}`}
          onClick={toggleBookmark}
          aria-pressed={post.bookmarked}
          aria-label={post.bookmarked ? 'Remove bookmark' : 'Bookmark'}
        >
          <Bookmark size={20} fill={post.bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>

      <Lightbox src={lightbox ? post.image : null} alt={post.content} onClose={() => setLightbox(false)} />

      <Modal open={confirmOpen} onClose={() => !deleting && setConfirmOpen(false)} width={400} className="confirm-modal">
        <div className="confirm-body" data-no-open>
          <h3>Delete this post?</h3>
          <p>This can’t be undone. It will be removed from your profile, the feed of anyone who follows you, and search results.</p>
          <button type="button" className="btn btn-danger btn-block" onClick={remove} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => setConfirmOpen(false)} disabled={deleting}>
            Cancel
          </button>
        </div>
      </Modal>
    </article>
  );
}
