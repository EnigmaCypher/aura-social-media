import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Hash, Heart, MessageCircle, Search, SearchX, X } from 'lucide-react';
import PostCard from '../components/PostCard';
import UserRow from '../components/UserRow';
import FollowButton from '../components/FollowButton';
import Avatar from '../components/Avatar';
import { EmptyState, ErrorState, LoadMore, PageHeader, PostSkeleton, Spinner, UserName, UserSkeleton } from '../components/ui';
import { api, qs } from '../lib/api';
import { compactNumber } from '../lib/time';
import { useDebounced, useDocumentTitle, usePaginated } from '../lib/hooks';

function SearchResults({ query }) {
  const [state, setState] = useState({ loading: true, users: [], posts: [], error: null });

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.get(`/search${qs({ q: query })}`)
      .then((d) => alive && setState({ loading: false, users: d.users, posts: d.posts, error: null }))
      .catch((err) => alive && setState({ loading: false, users: [], posts: [], error: err.message }));
    return () => {
      alive = false;
    };
  }, [query]);

  if (state.loading) {
    return (
      <div className="section">
        <UserSkeleton count={2} />
        <PostSkeleton count={2} />
      </div>
    );
  }
  if (state.error) return <ErrorState message={state.error} />;
  if (!state.users.length && !state.posts.length) {
    return <EmptyState icon={SearchX} title={`No results for “${query}”`} text="Try searching for a name, @username or #hashtag." />;
  }
  return (
    <>
      {state.users.length > 0 && (
        <section className="section">
          <h2 className="section-title">People</h2>
          <div className="card-list">
            {state.users.map((u) => <UserRow key={u.id} user={u} showBio />)}
          </div>
        </section>
      )}
      {state.posts.length > 0 && (
        <section className="section">
          <h2 className="section-title">Posts</h2>
          <div className="feed">
            {state.posts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                onDeleted={(id) => setState((s) => ({ ...s, posts: s.posts.filter((x) => x.id !== id) }))}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function PeopleCarousel() {
  const [people, setPeople] = useState(null);
  useEffect(() => {
    api.get('/users/suggestions?limit=12&all=1').then((d) => setPeople(d.users)).catch(() => setPeople([]));
  }, []);
  if (people && !people.length) return null;
  return (
    <section className="section">
      <h2 className="section-title">Popular creators</h2>
      <div className="people-carousel">
        {people === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="person-card sk" style={{ height: 210 }} />)}
        {people?.map((u) => (
          <div className="person-card" key={u.id}>
            <Link to={`/u/${u.username}`} className="person-link">
              <Avatar user={u} size={72} />
              <UserName user={u} />
              <span className="muted small">@{u.username}</span>
              <span className="muted small">{compactNumber(u.followerCount || 0)} followers</span>
            </Link>
            <FollowButton user={u} />
          </div>
        ))}
      </div>
    </section>
  );
}

function DiscoverGrid() {
  const fetchPage = useCallback((cursor) => api.get(`/posts/discover${qs({ cursor })}`), []);
  const { items, loading, hasMore, error, loadMore, retry } = usePaginated(fetchPage, 'discover');
  return (
    <section className="section">
      <h2 className="section-title">Discover</h2>
      {error && !items.length ? <ErrorState message={error} onRetry={retry} /> : (
        <div className="discover-grid">
          {items.map((p, i) => (
            <Link to={`/post/${p.id}`} key={p.id} className={`discover-tile ${i % 7 === 0 ? 'big' : ''}`}>
              <img src={p.image} alt={p.content || `Post by ${p.author.name}`} loading="lazy" />
              <span className="discover-overlay">
                <span><Heart size={16} fill="currentColor" /> {compactNumber(p.likeCount)}</span>
                <span><MessageCircle size={16} fill="currentColor" /> {compactNumber(p.commentCount)}</span>
              </span>
            </Link>
          ))}
          {loading && !items.length && Array.from({ length: 6 }, (_, i) => <div key={i} className="discover-tile sk" />)}
        </div>
      )}
      {hasMore && !error && <LoadMore onVisible={loadMore} disabled={loading} version={items.length} />}
      {loading && items.length > 0 && <div className="feed-loading"><Spinner /></div>}
    </section>
  );
}

function TrendingChips() {
  const [tags, setTags] = useState([]);
  useEffect(() => {
    api.get('/search/trending').then((d) => setTags(d.tags)).catch(() => {});
  }, []);
  if (!tags.length) return null;
  return (
    <div className="chip-row">
      {tags.map((t) => (
        <Link key={t.tag} to={`/tag/${encodeURIComponent(t.tag)}`} className="chip chip-tag">
          <Hash size={14} />
          {t.tag}
        </Link>
      ))}
    </div>
  );
}

export default function Explore() {
  useDocumentTitle('Explore');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const urlQuery = params.get('q') || '';
  const [input, setInput] = useState(urlQuery);
  const debounced = useDebounced(input.trim(), 350);
  const pushed = useRef(urlQuery);

  // Sync the box only when the URL changes from elsewhere (e.g. the sidebar search).
  useEffect(() => {
    if (urlQuery !== pushed.current) {
      pushed.current = urlQuery;
      setInput(urlQuery);
    }
  }, [urlQuery]);

  useEffect(() => {
    if (debounced === pushed.current) return;
    pushed.current = debounced;
    if (debounced) setParams({ q: debounced }, { replace: true });
    else setParams({}, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e) => {
    e.preventDefault();
    const q = input.trim();
    if (/^#[\p{L}\p{N}_]+$/u.test(q)) navigate(`/tag/${encodeURIComponent(q.slice(1).toLowerCase())}`);
    else if (q) {
      pushed.current = q;
      setParams({ q });
    }
  };

  return (
    <div className="page page-explore">
      <PageHeader title="Explore">
        <form className="search-box search-box-lg" onSubmit={submit} role="search">
          <Search size={20} />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search people, posts or #hashtags"
            aria-label="Search"
          />
          {input && (
            <button type="button" className="icon-btn" onClick={() => setInput('')} aria-label="Clear search">
              <X size={18} />
            </button>
          )}
        </form>
      </PageHeader>

      {urlQuery ? (
        <SearchResults query={urlQuery} />
      ) : (
        <>
          <TrendingChips />
          <PeopleCarousel />
          <DiscoverGrid />
        </>
      )}
    </div>
  );
}
