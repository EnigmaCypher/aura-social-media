import { useCallback, useRef, useState } from 'react';
import { ArrowUp, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import Composer from '../components/Composer';
import Feed from '../components/Feed';
import StoriesBar from '../components/Stories';
import { EmptyState, PageHeader, Tabs } from '../components/ui';
import { api, qs } from '../lib/api';
import { useDocumentTitle } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useSocketEvent } from '../context/RealtimeContext';

const TAB_KEY = 'aura-home-tab';

export default function Home() {
  useDocumentTitle('Home');
  const { user } = useAuth();
  const [tab, setTab] = useState(() => sessionStorage.getItem(TAB_KEY) || 'foryou');
  const [newPosts, setNewPosts] = useState(0);
  const feedRef = useRef(null);

  const changeTab = (t) => {
    setTab(t);
    setNewPosts(0);
    sessionStorage.setItem(TAB_KEY, t);
  };

  const fetchPage = useCallback(
    (cursor) => api.get(`/posts/${tab === 'following' ? 'feed' : 'latest'}${qs({ cursor })}`),
    [tab],
  );

  useSocketEvent('post:new', ({ authorId }) => {
    if (authorId !== user.id) setNewPosts((n) => n + 1);
  });

  const showNew = () => {
    setNewPosts(0);
    feedRef.current?.reload();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="page page-home">
      <PageHeader title="Home">
        <Tabs
          value={tab}
          onChange={changeTab}
          items={[
            { value: 'foryou', label: 'For you' },
            { value: 'following', label: 'Following' },
          ]}
        />
      </PageHeader>

      {newPosts > 0 && (
        <button type="button" className="new-posts-pill" onClick={showNew}>
          <ArrowUp size={16} /> {newPosts} new {newPosts === 1 ? 'post' : 'posts'}
        </button>
      )}

      <StoriesBar />
      <Composer />

      <Feed
        key={tab}
        cacheKey={tab}
        fetchPage={fetchPage}
        controller={feedRef}
        listenForNewPosts
        empty={
          <EmptyState
            icon={Users}
            title={tab === 'following' ? 'Your feed is quiet' : 'No posts yet'}
            text={tab === 'following'
              ? 'Follow people to see their posts here. Explore to find creators you’ll love.'
              : 'Be the first to share something with the community!'}
            action={tab === 'following' && <Link to="/explore" className="btn btn-primary">Explore people</Link>}
          />
        }
      />
    </div>
  );
}
