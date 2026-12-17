import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Check, CheckCheck, ImagePlus, MessageCircle, RotateCcw, Search, SendHorizontal, SquarePen, UserRound, X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import EmojiPicker, { insertAtCursor } from '../components/EmojiPicker';
import Lightbox from '../components/Lightbox';
import Modal from '../components/Modal';
import RichText from '../components/RichText';
import UserRow from '../components/UserRow';
import { imageError } from '../components/Composer';
import { EmptyState, ErrorState, Spinner, UserName, UserSkeleton } from '../components/ui';
import { api, qs } from '../lib/api';
import { clockTime, dayLabel, isSameDay, lastSeenText, timeAgo } from '../lib/time';
import { useAutosize, useDebounced, useDocumentTitle, useNow, useObjectUrl } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

const GROUP_GAP = 5 * 60 * 1000;
const toId = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/* ------------------------------------------------------------------ */
/* New conversation dialog                                             */
/* ------------------------------------------------------------------ */
function NewMessageDialog({ open, onClose, onPick }) {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query.trim(), 250);
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setResults(null);
    const req = debounced
      ? api.get(`/search${qs({ q: debounced, type: 'users' })}`).then((d) => d.users)
      : api.get('/users/suggestions?limit=8').then((d) => d.users);
    // Show people you follow first when there is no query.
    const followed = debounced
      ? Promise.resolve([])
      : api.get(`/users/${encodeURIComponent(user.username)}/following`).then((d) => d.items);
    Promise.all([req, followed])
      .then(([a, b]) => {
        if (!alive) return;
        const seen = new Set();
        setResults([...b, ...a].filter((u) => !seen.has(u.id) && seen.add(u.id)));
      })
      .catch(() => alive && setResults([]));
    return () => {
      alive = false;
    };
  }, [debounced, open, user.username]);

  return (
    <Modal open={open} onClose={onClose} title="New message" width={480}>
      <div className="new-message">
        <div className="search-box">
          <Search size={18} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people"
            aria-label="Search people"
          />
        </div>
        <div className="new-message-results">
          {results === null && <UserSkeleton count={4} />}
          {results?.length === 0 && <p className="muted center pad">No people found.</p>}
          {results?.map((u) => <UserRow key={u.id} user={u} onClick={onPick} action={null} />)}
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Chat view                                                           */
/* ------------------------------------------------------------------ */
function ChatView({ conversationId }) {
  const { user } = useAuth();
  const { socket, isOnline } = useRealtime();
  const toast = useToast();
  const navigate = useNavigate();
  const now = useNow(30000);

  const [conv, setConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherLastRead, setOtherLastRead] = useState(0);
  const [lastSeen, setLastSeen] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const preview = useObjectUrl(file);

  const listRef = useRef(null);
  const textRef = useRef(null);
  const fileRef = useRef(null);
  const stick = useRef(true);
  const restore = useRef(null);
  const typingOut = useRef({ sent: false, timer: null });
  const typingIn = useRef(null);
  useAutosize(textRef, text, 140);

  const other = conv?.other;
  useDocumentTitle(other ? other.name : 'Messages');

  const markRead = useCallback(() => {
    api.post(`/conversations/${conversationId}/read`).catch(() => {});
  }, [conversationId]);

  // Initial load
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.get(`/conversations/${conversationId}`),
      api.get(`/conversations/${conversationId}/messages`),
    ])
      .then(([c, m]) => {
        if (!alive) return;
        setConv(c.conversation);
        setOtherLastRead(c.conversation.otherLastReadId);
        setLastSeen(c.conversation.other.lastSeen);
        setMessages(m.messages);
        setHasMore(m.hasMore);
        stick.current = true;
        setLoading(false);
        markRead();
      })
      .catch((err) => {
        if (!alive) return;
        setError(err.status === 404 ? 'This conversation doesn’t exist.' : err.message);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [conversationId, markRead]);

  // Stop "typing" for the other person when leaving.
  useEffect(() => () => {
    const t = typingOut.current;
    clearTimeout(t.timer);
    clearTimeout(typingIn.current);
    if (t.sent) socket?.emit('typing', { conversationId, isTyping: false });
  }, [socket, conversationId]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') markRead();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [markRead]);

  /* ---------- realtime ---------- */
  useSocketEvent('message:new', ({ conversationId: cid, message }) => {
    if (cid !== conversationId) return;
    setMessages((list) => {
      if (list.some((m) => m.id === message.id)) return list;
      if (message.clientId) {
        const i = list.findIndex((m) => m.clientId === message.clientId);
        if (i >= 0) {
          const copy = [...list];
          copy[i] = message;
          return copy;
        }
      }
      return [...list, message];
    });
    if (message.senderId !== user.id) {
      setOtherTyping(false);
      if (document.visibilityState === 'visible') markRead();
    }
  });

  useSocketEvent('typing', ({ conversationId: cid, userId, isTyping }) => {
    if (cid !== conversationId || userId === user.id) return;
    setOtherTyping(isTyping);
    clearTimeout(typingIn.current);
    if (isTyping) typingIn.current = setTimeout(() => setOtherTyping(false), 6000);
  });

  useSocketEvent('conversation:read', ({ conversationId: cid, userId, lastReadId }) => {
    if (cid === conversationId && userId !== user.id) setOtherLastRead((v) => Math.max(v, lastReadId));
  });

  useSocketEvent('presence', ({ userId, online, lastSeen: ts }) => {
    if (userId === other?.id && !online && ts) setLastSeen(ts);
  });

  /* ---------- scrolling ---------- */
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (restore.current) {
      el.scrollTop = el.scrollHeight - restore.current.height + restore.current.top;
      restore.current = null;
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, otherTyping, loading, preview]);

  const loadOlder = useCallback(async () => {
    const first = messages.find((m) => typeof m.id === 'number');
    if (!first || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const d = await api.get(`/conversations/${conversationId}/messages?before=${first.id}`);
      const el = listRef.current;
      restore.current = el ? { height: el.scrollHeight, top: el.scrollTop } : null;
      setMessages((list) => {
        const ids = new Set(list.map((m) => m.id));
        return [...d.messages.filter((m) => !ids.has(m.id)), ...list];
      });
      setHasMore(d.hasMore);
    } catch (err) {
      toast(err.message, { type: 'error' });
    } finally {
      setLoadingOlder(false);
    }
  }, [messages, loadingOlder, hasMore, conversationId, toast]);

  const keepAtBottom = () => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  };

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (el.scrollTop < 120 && hasMore && !loadingOlder) loadOlder();
  };

  /* ---------- sending ---------- */
  const emitTyping = (value) => {
    if (!socket) return;
    const t = typingOut.current;
    clearTimeout(t.timer);
    if (value.trim()) {
      if (!t.sent) {
        socket.emit('typing', { conversationId, isTyping: true });
        t.sent = true;
      }
      t.timer = setTimeout(() => {
        socket.emit('typing', { conversationId, isTyping: false });
        t.sent = false;
      }, 2500);
    } else if (t.sent) {
      socket.emit('typing', { conversationId, isTyping: false });
      t.sent = false;
    }
  };

  const deliver = async (temp, attachment) => {
    const fd = new FormData();
    fd.append('content', temp.content);
    fd.append('clientId', temp.clientId);
    if (attachment) fd.append('image', attachment);
    try {
      const { message } = await api.post(`/conversations/${conversationId}/messages`, fd);
      setMessages((list) => (list.some((m) => m.id === message.id)
        ? list.filter((m) => m.clientId !== temp.clientId || m.id === message.id)
        : list.map((m) => (m.clientId === temp.clientId ? message : m))));
      if (temp.localImage) setTimeout(() => URL.revokeObjectURL(temp.localImage), 15000);
    } catch (err) {
      setMessages((list) => list.map((m) => (m.clientId === temp.clientId ? { ...m, pending: false, failed: true, file: attachment } : m)));
      toast(err.message, { type: 'error' });
    }
  };

  const send = (e) => {
    e?.preventDefault();
    const content = text.trim();
    if (!content && !file) return;
    if ([...content].length > 2000) {
      toast('Messages can be at most 2000 characters', { type: 'error' });
      return;
    }
    const clientId = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const localImage = file ? URL.createObjectURL(file) : null;
    const temp = {
      id: `tmp-${clientId}`,
      clientId,
      conversationId,
      senderId: user.id,
      content,
      image: localImage,
      localImage,
      createdAt: Date.now(),
      pending: true,
    };
    stick.current = true;
    setMessages((list) => [...list, temp]);
    const attachment = file;
    setText('');
    setFile(null);
    emitTyping('');
    deliver(temp, attachment);
    textRef.current?.focus();
  };

  const retry = (m) => {
    setMessages((list) => list.map((x) => (x.clientId === m.clientId ? { ...x, pending: true, failed: false } : x)));
    deliver(m, m.file);
  };

  const chooseFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const err = imageError(f);
    if (err) return toast(err, { type: 'error' });
    setFile(f);
    textRef.current?.focus();
  };

  /* ---------- render ---------- */
  const lastMine = useMemo(() => {
    const last = messages[messages.length - 1];
    return last && last.senderId === user.id ? last : null;
  }, [messages, user.id]);

  if (loading) {
    return (
      <div className="chat-loading">
        <Spinner size={28} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="chat-empty">
        <ErrorState message={error} />
        <Link to="/messages" className="btn btn-ghost">Back to messages</Link>
      </div>
    );
  }

  const online = isOnline(other.id);
  const status = otherTyping ? 'typing…' : online ? 'Active now' : lastSeenText(lastSeen, now);

  return (
    <div className="chat">
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={() => navigate('/messages')} aria-label="Back to conversations">
          <ArrowLeft size={20} />
        </button>
        <Link to={`/u/${other.username}`} className="chat-peer">
          <Avatar user={other} size={42} online={online} />
          <span className="chat-peer-info">
            <UserName user={other} />
            <span className={`chat-status ${otherTyping ? 'typing' : online ? 'online' : ''}`}>{status}</span>
          </span>
        </Link>
        <Link to={`/u/${other.username}`} className="icon-btn" aria-label="View profile" title="View profile">
          <UserRound size={20} />
        </Link>
      </header>

      <div className="chat-messages" ref={listRef} onScroll={onScroll}>
        {hasMore ? (
          <div className="chat-older">{loadingOlder ? <Spinner size={18} /> : <button type="button" className="btn btn-ghost btn-xs" onClick={loadOlder}>Load earlier messages</button>}</div>
        ) : (
          <div className="chat-intro">
            <Avatar user={other} size={84} />
            <UserName user={other} className="big" />
            <span className="muted">@{other.username} · Aura</span>
            <Link to={`/u/${other.username}`} className="btn btn-outline btn-sm">View profile</Link>
            {messages.length === 0 && <p className="muted small">Say hi to {other.name.split(' ')[0]} 👋</p>}
          </div>
        )}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const mine = m.senderId === user.id;
          const newDay = !prev || !isSameDay(prev.createdAt, m.createdAt);
          const withPrev = !!prev && !newDay && prev.senderId === m.senderId && m.createdAt - prev.createdAt < GROUP_GAP;
          const withNext = !!next && next.senderId === m.senderId && isSameDay(next.createdAt, m.createdAt)
            && next.createdAt - m.createdAt < GROUP_GAP;
          const imageOnly = m.image && !m.content;
          const isLastMine = lastMine === m;

          return (
            <Fragment key={m.clientId || m.id}>
              {newDay && (
                <div className="day-divider">
                  <span>{dayLabel(m.createdAt, now)}</span>
                </div>
              )}
              <div className={`msg-row ${mine ? 'mine' : 'theirs'} ${withPrev ? 'with-prev' : ''} ${withNext ? 'with-next' : ''}`}>
                {!mine && <div className="msg-avatar">{!withNext && <Avatar user={other} size={28} />}</div>}
                <div className="msg-stack">
                  <div
                    className={`bubble ${imageOnly ? 'image-only' : ''} ${m.pending ? 'pending' : ''} ${m.failed ? 'failed' : ''}`}
                    title={clockTime(m.createdAt)}
                  >
                    {m.image && (
                      <button type="button" className="bubble-image" onClick={() => setLightbox(m.image)}>
                        <img src={m.image} alt="Shared" onLoad={keepAtBottom} />
                      </button>
                    )}
                    {m.content && <p><RichText text={m.content} /></p>}
                  </div>
                  {m.failed ? (
                    <button type="button" className="msg-failed" onClick={() => retry(m)}>
                      <RotateCcw size={13} /> Not sent · Tap to retry
                    </button>
                  ) : isLastMine ? (
                    <span className="msg-meta">
                      {m.pending ? 'Sending…' : typeof m.id === 'number' && m.id <= otherLastRead ? (
                        <><CheckCheck size={14} className="seen" /> Seen</>
                      ) : (
                        <><Check size={14} /> Sent {clockTime(m.createdAt)}</>
                      )}
                    </span>
                  ) : !withNext ? (
                    <span className="msg-meta">{clockTime(m.createdAt)}</span>
                  ) : null}
                </div>
              </div>
            </Fragment>
          );
        })}

        {otherTyping && (
          <div className="msg-row theirs">
            <div className="msg-avatar"><Avatar user={other} size={28} /></div>
            <div className="bubble typing-bubble" aria-label={`${other.name} is typing`}>
              <span /><span /><span />
            </div>
          </div>
        )}
      </div>

      <form className="chat-composer" onSubmit={send}>
        {preview && (
          <div className="chat-attachment">
            <img src={preview} alt="Attachment preview" />
            <button type="button" className="icon-btn" onClick={() => setFile(null)} aria-label="Remove image">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="chat-input-row">
          <button type="button" className="icon-btn accent" onClick={() => fileRef.current?.click()} aria-label="Send a photo">
            <ImagePlus size={21} />
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={chooseFile} />
          <EmojiPicker placement="top" onPick={(emoji) => setText((t) => insertAtCursor(textRef.current, t, emoji))} />
          <textarea
            ref={textRef}
            rows={1}
            value={text}
            placeholder={`Message ${other.name.split(' ')[0]}…`}
            aria-label="Message"
            onChange={(e) => {
              setText(e.target.value);
              emitTyping(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button type="submit" className="send-btn" disabled={!text.trim() && !file} aria-label="Send">
            <SendHorizontal size={20} />
          </button>
        </div>
      </form>

      <Lightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Messages page                                                       */
/* ------------------------------------------------------------------ */
export default function Messages() {
  const { conversationId } = useParams();
  const activeId = toId(conversationId);
  useDocumentTitle(activeId ? null : 'Messages');
  const { user } = useAuth();
  const { isOnline, setActiveConversation } = useRealtime();
  const toast = useToast();
  const navigate = useNavigate();
  const now = useNow();

  const [convs, setConvs] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [typing, setTyping] = useState({});
  const typingTimers = useRef({});
  const convsRef = useRef(convs);
  convsRef.current = convs;

  const load = useCallback(() => {
    api.get('/conversations')
      .then((d) => {
        setConvs(d.conversations);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    setActiveConversation(activeId);
    if (activeId) setConvs((list) => list?.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)));
    return () => setActiveConversation(null);
  }, [activeId, setActiveConversation]);

  // Load the list again if we navigate to a conversation that isn't in it yet.
  useEffect(() => {
    if (activeId && convs && !convs.some((c) => c.id === activeId)) load();
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => Object.values(typingTimers.current).forEach(clearTimeout), []);

  useSocketEvent('message:new', ({ conversationId: cid, message }) => {
    if (!convsRef.current?.some((c) => c.id === cid)) {
      load();
      return;
    }
    const mine = message.senderId === user.id;
    const viewing = cid === activeId && document.visibilityState === 'visible';
    setConvs((list) => {
      const c = list.find((x) => x.id === cid);
      if (!c) return list;
      const updated = {
        ...c,
        lastMessage: message,
        updatedAt: message.createdAt,
        unread: mine || viewing ? 0 : c.unread + 1,
      };
      return [updated, ...list.filter((x) => x.id !== cid)];
    });
    if (!mine) setTyping((t) => ({ ...t, [cid]: false }));
  });

  useSocketEvent('conversation:read', ({ conversationId: cid, userId, lastReadId }) => {
    setConvs((list) => list?.map((c) => {
      if (c.id !== cid) return c;
      return userId === user.id ? { ...c, unread: 0 } : { ...c, otherLastReadId: lastReadId };
    }));
  });

  useSocketEvent('typing', ({ conversationId: cid, userId, isTyping }) => {
    if (userId === user.id) return;
    setTyping((t) => ({ ...t, [cid]: isTyping }));
    clearTimeout(typingTimers.current[cid]);
    if (isTyping) {
      typingTimers.current[cid] = setTimeout(() => setTyping((t) => ({ ...t, [cid]: false })), 6000);
    }
  });

  const startConversation = async (person) => {
    setNewOpen(false);
    try {
      const { conversation } = await api.post('/conversations', { userId: person.id });
      setConvs((list) => (list?.some((c) => c.id === conversation.id) ? list : [conversation, ...(list || [])]));
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  };

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!convs) return null;
    if (!f) return convs;
    return convs.filter((c) => c.other.name.toLowerCase().includes(f) || c.other.username.toLowerCase().includes(f));
  }, [convs, filter]);

  const preview = (c) => {
    if (typing[c.id]) return <span className="typing-text">typing…</span>;
    const m = c.lastMessage;
    if (!m) return <span className="muted">Start the conversation</span>;
    const prefix = m.senderId === user.id ? 'You: ' : '';
    return `${prefix}${m.content || '📷 Photo'}`;
  };

  return (
    <div className={`messages-page ${activeId ? 'has-active' : ''}`}>
      <section className="conv-pane">
        <header className="conv-header">
          <h1>Messages</h1>
          <button type="button" className="icon-btn" onClick={() => setNewOpen(true)} aria-label="New message" title="New message">
            <SquarePen size={20} />
          </button>
        </header>
        <div className="conv-search">
          <div className="search-box">
            <Search size={17} />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
          </div>
        </div>

        <div className="conv-list">
          {visible === null && !error && <UserSkeleton count={6} />}
          {error && <ErrorState message={error} onRetry={load} />}
          {visible?.length === 0 && !filter && (
            <div className="conv-empty">
              <p className="muted">No conversations yet.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setNewOpen(true)}>Start a chat</button>
            </div>
          )}
          {visible?.length === 0 && filter && <p className="muted center pad">No matches.</p>}
          {visible?.map((c) => (
            <Link
              key={c.id}
              to={`/messages/${c.id}`}
              className={`conv-item ${c.id === activeId ? 'active' : ''} ${c.unread ? 'unread' : ''}`}
            >
              <Avatar user={c.other} size={52} online={isOnline(c.other.id)} />
              <span className="conv-info">
                <span className="conv-top">
                  <UserName user={c.other} />
                  {c.lastMessage && <span className="conv-time">{timeAgo(c.lastMessage.createdAt, now)}</span>}
                </span>
                <span className="conv-bottom">
                  <span className="conv-preview">{preview(c)}</span>
                  {c.unread > 0 && c.id !== activeId && <span className="unread-dot">{c.unread > 9 ? '9+' : c.unread}</span>}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="chat-pane">
        {activeId ? (
          <ChatView key={activeId} conversationId={activeId} />
        ) : (
          <div className="chat-empty">
            <EmptyState
              icon={MessageCircle}
              title="Your messages"
              text="Send private messages to friends and creators. Messages arrive instantly."
              action={<button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>New message</button>}
            />
          </div>
        )}
      </section>

      <NewMessageDialog open={newOpen} onClose={() => setNewOpen(false)} onPick={startConversation} />
    </div>
  );
}
