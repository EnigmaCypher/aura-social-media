import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { FileX, MessageCircle, Trash2 } from 'lucide-react';
import Avatar from '../components/Avatar';
import EmojiPicker, { insertAtCursor } from '../components/EmojiPicker';
import PostCard from '../components/PostCard';
import RichText from '../components/RichText';
import { EmptyState, ErrorState, LoadMore, PageHeader, PostSkeleton, Spinner, UserName } from '../components/ui';
import { api, qs } from '../lib/api';
import { fullDate, timeAgo } from '../lib/time';
import { useAutosize, useDocumentTitle, useNow, usePaginated } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const COMMENT_MAX = 300;

function CommentForm({ postId, onCreated, autoFocus }) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useAutosize(ref, text, 200);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  const count = [...text].length;
  const canSend = text.trim() && count <= COMMENT_MAX && !busy;

  const submit = async (e) => {
    e?.preventDefault();
    if (!canSend) return;
    setBusy(true);
    try {
      const d = await api.post(`/posts/${postId}/comments`, { content: text });
      setText('');
      onCreated(d.comment, d.commentCount);
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="comment-form" onSubmit={submit}>
      <Avatar user={user} size={40} />
      <div className="comment-input">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          placeholder="Write a reply…"
          aria-label="Write a reply"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
          }}
        />
        <div className="comment-input-bar">
          <EmojiPicker size={18} onPick={(emoji) => setText((t) => insertAtCursor(ref.current, t, emoji))} />
          <span className={`muted small ${count > COMMENT_MAX ? 'text-danger' : ''}`}>{count > 0 ? `${count}/${COMMENT_MAX}` : ''}</span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!canSend}>
            {busy ? 'Replying…' : 'Reply'}
          </button>
        </div>
      </div>
    </form>
  );
}

function Comment({ comment, canDelete, onDelete, now }) {
  const a = comment.author;
  return (
    <div className="comment">
      <Link to={`/u/${a.username}`}>
        <Avatar user={a} size={40} />
      </Link>
      <div className="comment-body">
        <div className="comment-head">
          <Link to={`/u/${a.username}`}><UserName user={a} /></Link>
          <span className="muted">@{a.username}</span>
          <span className="muted">·</span>
          <span className="muted" title={fullDate(comment.createdAt)}>{timeAgo(comment.createdAt, now)}</span>
          {canDelete && (
            <button type="button" className="icon-btn comment-delete" onClick={() => onDelete(comment)} aria-label="Delete comment">
              <Trash2 size={15} />
            </button>
          )}
        </div>
        <p className="comment-text"><RichText text={comment.content} /></p>
      </div>
    </div>
  );
}

export default function PostPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const now = useNow();
  const [post, setPost] = useState(null);
  const [error, setError] = useState(null);
  useDocumentTitle(post ? `${post.author.name}: “${(post.content || 'Photo').slice(0, 40)}”` : 'Post');

  useEffect(() => {
    let alive = true;
    setPost(null);
    setError(null);
    api.get(`/posts/${encodeURIComponent(id)}`)
      .then((d) => alive && setPost(d.post))
      .catch((err) => alive && setError({ status: err.status, message: err.message }));
    return () => {
      alive = false;
    };
  }, [id]);

  const fetchComments = useCallback((cursor) => api.get(`/posts/${encodeURIComponent(id)}/comments${qs({ cursor })}`), [id]);
  const comments = usePaginated(fetchComments, `comments-${id}`);

  const onCreated = (comment, commentCount) => {
    comments.setItems((list) => [...list, comment]);
    setPost((p) => ({ ...p, commentCount }));
    toast('Reply posted', { type: 'success', duration: 2000 });
  };

  const deleteComment = async (comment) => {
    try {
      const d = await api.del(`/posts/${post.id}/comments/${comment.id}`);
      comments.setItems((list) => list.filter((c) => c.id !== comment.id));
      setPost((p) => ({ ...p, commentCount: d.commentCount }));
      toast('Comment deleted', { type: 'success', duration: 2000 });
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  };

  return (
    <div className="page">
      <PageHeader back title="Post" />
      {error ? (
        error.status === 404 ? (
          <EmptyState icon={FileX} title="This post doesn’t exist" text="It may have been deleted by its author." action={<Link to="/" className="btn btn-primary">Back home</Link>} />
        ) : (
          <ErrorState message={error.message} />
        )
      ) : !post ? (
        <PostSkeleton count={1} />
      ) : (
        <>
          <PostCard key={post.id} post={post} detail onChange={setPost} onDeleted={() => navigate('/', { replace: true })} />
          <section className="comments">
            <CommentForm postId={post.id} onCreated={onCreated} autoFocus={!!location.state?.focusComment} />
            {!comments.items.length && comments.loading && <div className="feed-loading"><Spinner /></div>}
            {comments.error && <ErrorState message={comments.error} onRetry={comments.retry} />}
            {!comments.items.length && !comments.loading && !comments.error && (
              <div className="comments-empty">
                <MessageCircle size={22} />
                <span>No replies yet. Start the conversation!</span>
              </div>
            )}
            {comments.items.map((c) => (
              <Comment
                key={c.id}
                comment={c}
                now={now}
                canDelete={c.author.id === user.id || post.author.id === user.id}
                onDelete={deleteComment}
              />
            ))}
            {comments.hasMore && <LoadMore onVisible={comments.loadMore} disabled={comments.loading} version={comments.items.length} />}
          </section>
        </>
      )}
    </div>
  );
}
