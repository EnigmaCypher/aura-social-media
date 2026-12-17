import { useCallback, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AtSign, Bell, Heart, MessageCircle, UserPlus } from 'lucide-react';
import Avatar from '../components/Avatar';
import FollowButton from '../components/FollowButton';
import { EmptyState, ErrorState, LoadMore, PageHeader, Spinner, UserSkeleton } from '../components/ui';
import { api, qs } from '../lib/api';
import { timeAgo } from '../lib/time';
import { useDocumentTitle, useNow, usePaginated } from '../lib/hooks';
import { NOTIFICATION_TEXT, useRealtime, useSocketEvent } from '../context/RealtimeContext';

const TYPE_ICON = {
  like: { icon: Heart, cls: 'like' },
  comment: { icon: MessageCircle, cls: 'comment' },
  follow: { icon: UserPlus, cls: 'follow' },
  mention: { icon: AtSign, cls: 'mention' },
};

function NotificationItem({ n, now }) {
  const navigate = useNavigate();
  const { icon: Icon, cls } = TYPE_ICON[n.type] || TYPE_ICON.like;
  const target = n.post ? `/post/${n.post.id}` : `/u/${n.actor.username}`;
  const snippet = n.comment?.content || n.post?.content;

  return (
    <div
      className={`notification ${n.read ? '' : 'unread'}`}
      role="link"
      tabIndex={0}
      onClick={(e) => {
        if (!e.target.closest('a, button')) navigate(target);
      }}
      onKeyDown={(e) => e.key === 'Enter' && navigate(target)}
    >
      <div className="notification-avatar">
        <Link to={`/u/${n.actor.username}`}>
          <Avatar user={n.actor} size={48} />
        </Link>
        <span className={`notification-type ${cls}`}>
          <Icon size={12} fill={n.type === 'like' ? 'currentColor' : 'none'} strokeWidth={2.6} />
        </span>
      </div>
      <div className="notification-body">
        <p>
          <Link to={`/u/${n.actor.username}`} className="strong">{n.actor.name}</Link>{' '}
          {n.type === 'mention' && n.comment ? 'mentioned you in a comment' : NOTIFICATION_TEXT[n.type]}
          <span className="muted"> · {timeAgo(n.createdAt, now)}</span>
        </p>
        {snippet && <p className="notification-snippet">{snippet}</p>}
      </div>
      {n.type === 'follow' ? (
        <FollowButton user={{ ...n.actor, followsYou: true }} />
      ) : n.post?.image ? (
        <img className="notification-thumb" src={n.post.image} alt="" loading="lazy" />
      ) : null}
    </div>
  );
}

export default function Notifications() {
  useDocumentTitle('Notifications');
  const { setNotifCount } = useRealtime();
  const now = useNow();
  const fetchPage = useCallback((cursor) => api.get(`/notifications${qs({ cursor })}`), []);
  const { items, loading, hasMore, error, loadMore, retry, setItems } = usePaginated(fetchPage, 'notifications');

  // Clear the badge now; mark as read on the server after the first page has loaded
  // so unread items are still highlighted on this visit.
  const marked = useRef(false);
  useEffect(() => {
    setNotifCount(0);
  }, [setNotifCount]);
  useEffect(() => {
    if (!loading && !marked.current) {
      marked.current = true;
      api.post('/notifications/read-all').catch(() => {});
    }
  }, [loading]);

  useSocketEvent('notification:new', (n) => {
    setItems((list) => [n, ...list.filter((x) => x.id !== n.id)]);
    api.post('/notifications/read-all').catch(() => {});
  });

  return (
    <div className="page">
      <PageHeader title="Notifications" />
      {!items.length && loading && <div className="card-list"><UserSkeleton count={6} /></div>}
      {!items.length && error && <ErrorState message={error} onRetry={retry} />}
      {!items.length && !loading && !error && (
        <EmptyState
          icon={Bell}
          title="Nothing to see here — yet"
          text="Likes, comments, mentions and new followers will show up here."
        />
      )}
      {items.length > 0 && (
        <div className="notification-list">
          {items.map((n) => <NotificationItem key={n.id} n={n} now={now} />)}
        </div>
      )}
      {hasMore && items.length > 0 && <LoadMore onVisible={loadMore} disabled={loading} version={items.length} />}
      {loading && items.length > 0 && <div className="feed-loading"><Spinner /></div>}
    </div>
  );
}
