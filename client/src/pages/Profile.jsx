import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Heart, ImageIcon, Link2, MapPin, MessageCircle, MessageSquareText, UserX } from 'lucide-react';
import Avatar from '../components/Avatar';
import Feed from '../components/Feed';
import FollowButton from '../components/FollowButton';
import Lightbox from '../components/Lightbox';
import Modal from '../components/Modal';
import RichText from '../components/RichText';
import UserRow from '../components/UserRow';
import { EmptyState, ErrorState, LoadMore, PageHeader, Spinner, Tabs, UserName, UserSkeleton } from '../components/ui';
import { api, qs } from '../lib/api';
import { compactNumber, lastSeenText, monthYear } from '../lib/time';
import { useDocumentTitle, usePaginated } from '../lib/hooks';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

function ConnectionsModal({ username, kind, onClose }) {
  const fetchPage = useCallback(
    (cursor) => api.get(`/users/${encodeURIComponent(username)}/${kind}${qs({ cursor })}`),
    [username, kind],
  );
  const { items, loading, hasMore, error, loadMore, retry } = usePaginated(fetchPage, `${username}-${kind}`);
  return (
    <Modal open onClose={onClose} title={kind === 'followers' ? 'Followers' : 'Following'} width={480}>
      <div className="connections">
        {!items.length && loading && <UserSkeleton count={5} />}
        {error && <ErrorState message={error} onRetry={retry} />}
        {!items.length && !loading && !error && (
          <p className="muted center pad">
            {kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
          </p>
        )}
        {items.map((u) => <UserRow key={u.id} user={u} showBio />)}
        {hasMore && <LoadMore onVisible={loadMore} disabled={loading} version={items.length} />}
        {loading && items.length > 0 && <div className="feed-loading"><Spinner /></div>}
      </div>
    </Modal>
  );
}

function MediaGrid({ username }) {
  const fetchPage = useCallback(
    (cursor) => api.get(`/users/${encodeURIComponent(username)}/posts${qs({ cursor, media: 1 })}`),
    [username],
  );
  const { items, loading, hasMore, error, loadMore, retry } = usePaginated(fetchPage, `${username}-media`);
  if (!items.length && loading) {
    return <div className="media-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="media-tile sk" />)}</div>;
  }
  if (error && !items.length) return <ErrorState message={error} onRetry={retry} />;
  if (!items.length) return <EmptyState icon={ImageIcon} title="No photos yet" text="Photos and art shared in posts will appear here." />;
  return (
    <>
      <div className="media-grid">
        {items.map((p) => (
          <Link key={p.id} to={`/post/${p.id}`} className="media-tile">
            <img src={p.image} alt={p.content || 'Photo'} loading="lazy" />
            <span className="discover-overlay">
              <span><Heart size={16} fill="currentColor" /> {compactNumber(p.likeCount)}</span>
              <span><MessageCircle size={16} fill="currentColor" /> {compactNumber(p.commentCount)}</span>
            </span>
          </Link>
        ))}
      </div>
      {hasMore && <LoadMore onVisible={loadMore} disabled={loading} version={items.length} />}
    </>
  );
}

export default function Profile() {
  const { username } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { isOnline } = useRealtime();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('posts');
  const [connections, setConnections] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [messaging, setMessaging] = useState(false);
  useDocumentTitle(profile ? `${profile.name} (@${profile.username})` : 'Profile');

  useEffect(() => {
    let alive = true;
    setProfile(null);
    setError(null);
    setTab('posts');
    setConnections(null);
    api.get(`/users/${encodeURIComponent(username)}`)
      .then((d) => alive && setProfile(d.user))
      .catch((err) => alive && setError({ status: err.status, message: err.message }));
    return () => {
      alive = false;
    };
  }, [username]);

  const postsFetch = useCallback(
    (cursor) => api.get(`/users/${encodeURIComponent(username)}/posts${qs({ cursor })}`),
    [username],
  );
  const likesFetch = useCallback(
    (cursor) => api.get(`/users/${encodeURIComponent(username)}/likes${qs({ cursor })}`),
    [username],
  );

  const message = async () => {
    setMessaging(true);
    try {
      const { conversation } = await api.post('/conversations', { userId: profile.id });
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      toast(err.message, { type: 'error' });
      setMessaging(false);
    }
  };

  if (error) {
    return (
      <div className="page">
        <PageHeader back title="Profile" />
        {error.status === 404 ? (
          <EmptyState icon={UserX} title="This account doesn’t exist" text="Try searching for another person." action={<Link to="/explore" className="btn btn-primary">Explore</Link>} />
        ) : (
          <ErrorState message={error.message} />
        )}
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="page">
        <PageHeader back title="Profile" />
        <div className="profile-hero">
          <div className="profile-cover sk" />
          <div className="profile-body">
            <div className="sk sk-circle profile-avatar-sk" />
            <div className="sk sk-line" style={{ width: '40%', height: 20, marginTop: 70 }} />
            <div className="sk sk-line" style={{ width: '25%' }} />
            <div className="sk sk-line" style={{ width: '80%', marginTop: 16 }} />
          </div>
        </div>
      </div>
    );
  }

  const online = isOnline(profile.id);

  return (
    <div className="page page-profile">
      <PageHeader back title={<UserName user={profile} />} subtitle={`${compactNumber(profile.postCount)} posts`} />

      <section className="profile-hero">
        <div
          className={`profile-cover ${profile.cover ? 'has-image' : ''}`}
          style={profile.cover ? { backgroundImage: `url("${profile.cover}")` } : undefined}
          onClick={() => profile.cover && setLightbox(profile.cover)}
          role={profile.cover ? 'button' : undefined}
          aria-label={profile.cover ? 'View cover photo' : undefined}
        />
        <div className="profile-body">
          <div className="profile-top">
            <button
              type="button"
              className="profile-avatar"
              onClick={() => profile.avatar && setLightbox(profile.avatar)}
              aria-label="View profile photo"
            >
              <Avatar user={profile} size={132} online={online} />
            </button>
            <div className="profile-actions">
              {profile.isMe ? (
                <Link to="/settings" className="btn btn-outline">Edit profile</Link>
              ) : (
                <>
                  <button type="button" className="btn btn-outline btn-icon" onClick={message} disabled={messaging} aria-label={`Message ${profile.name}`} title="Message">
                    <MessageSquareText size={19} />
                  </button>
                  <FollowButton
                    user={profile}
                    size="md"
                    onChange={(d) => setProfile((p) => ({ ...p, isFollowing: d.following, followerCount: d.followerCount }))}
                  />
                </>
              )}
            </div>
          </div>

          <div className="profile-names">
            <h2><UserName user={profile} /></h2>
            <div className="profile-handle">
              <span className="muted">@{profile.username}</span>
              {profile.followsYou && !profile.isMe && <span className="chip chip-xs">Follows you</span>}
              {!profile.isMe && (
                <span className={`presence ${online ? 'online' : ''}`}>
                  {online ? 'Active now' : lastSeenText(profile.lastSeen)}
                </span>
              )}
            </div>
          </div>

          {profile.bio && <p className="profile-bio"><RichText text={profile.bio} /></p>}

          <div className="profile-meta">
            {profile.location && <span><MapPin size={16} /> {profile.location}</span>}
            {profile.website && (
              <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow">
                <Link2 size={16} /> {profile.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
              </a>
            )}
            <span><CalendarDays size={16} /> Joined {monthYear(profile.createdAt)}</span>
          </div>

          <div className="profile-stats">
            <div className="stat">
              <strong>{compactNumber(profile.postCount)}</strong>
              <span>Posts</span>
            </div>
            <button type="button" className="stat" onClick={() => setConnections('followers')}>
              <strong>{compactNumber(profile.followerCount)}</strong>
              <span>Followers</span>
            </button>
            <button type="button" className="stat" onClick={() => setConnections('following')}>
              <strong>{compactNumber(profile.followingCount)}</strong>
              <span>Following</span>
            </button>
          </div>
        </div>
      </section>

      <div className="profile-tabs">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'posts', label: 'Posts' },
            { value: 'media', label: 'Media' },
            { value: 'likes', label: 'Likes' },
          ]}
        />
      </div>

      {tab === 'posts' && (
        <Feed
          key={`${username}-posts`}
          cacheKey={`${username}-posts`}
          fetchPage={postsFetch}
          listenForNewPosts={profile.isMe}
          empty={<EmptyState icon={MessageSquareText} title={profile.isMe ? 'You haven’t posted yet' : 'No posts yet'} text={profile.isMe ? 'Share your first moment with the world.' : `When @${profile.username} posts, it’ll show up here.`} />}
        />
      )}
      {tab === 'media' && <MediaGrid username={username} />}
      {tab === 'likes' && (
        <Feed
          key={`${username}-likes`}
          cacheKey={`${username}-likes`}
          fetchPage={likesFetch}
          empty={<EmptyState icon={Heart} title="No likes yet" text="Liked posts will show up here." />}
        />
      )}

      {connections && (
        <ConnectionsModal username={profile.username} kind={connections} onClose={() => setConnections(null)} />
      )}
      <Lightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
