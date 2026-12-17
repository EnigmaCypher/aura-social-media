import { useCallback } from 'react';
import { Bookmark } from 'lucide-react';
import Feed from '../components/Feed';
import { EmptyState, PageHeader } from '../components/ui';
import { api, qs } from '../lib/api';
import { useDocumentTitle } from '../lib/hooks';

export default function Bookmarks() {
  useDocumentTitle('Bookmarks');
  const fetchPage = useCallback((cursor) => api.get(`/posts/bookmarks${qs({ cursor })}`), []);
  return (
    <div className="page">
      <PageHeader title="Bookmarks" subtitle="Posts you saved for later" />
      <Feed
        cacheKey="bookmarks"
        fetchPage={fetchPage}
        empty={
          <EmptyState
            icon={Bookmark}
            title="Save posts for later"
            text="Tap the bookmark icon on any post to keep it here. Only you can see your bookmarks."
          />
        }
      />
    </div>
  );
}
