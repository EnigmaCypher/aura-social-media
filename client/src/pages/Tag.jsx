import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Hash } from 'lucide-react';
import Feed from '../components/Feed';
import { EmptyState, PageHeader } from '../components/ui';
import { api, qs } from '../lib/api';
import { useDocumentTitle } from '../lib/hooks';

export default function Tag() {
  const { tag } = useParams();
  const clean = (tag || '').toLowerCase();
  useDocumentTitle(`#${clean}`);
  const [total, setTotal] = useState(null);

  const fetchPage = useCallback(
    (cursor) => api.get(`/posts/tag/${encodeURIComponent(clean)}${qs({ cursor })}`),
    [clean],
  );
  const onFirstPage = useCallback((data) => setTotal(data.total ?? null), []);

  return (
    <div className="page">
      <PageHeader
        back
        title={`#${clean}`}
        subtitle={total === null ? ' ' : `${total} ${total === 1 ? 'post' : 'posts'}`}
      />
      <div className="tag-hero">
        <div className="tag-hero-icon"><Hash size={30} /></div>
        <div>
          <h2>#{clean}</h2>
          <p className="muted">Posts from the community tagged with #{clean}</p>
        </div>
      </div>
      <Feed
        key={clean}
        cacheKey={clean}
        fetchPage={fetchPage}
        onFirstPage={onFirstPage}
        empty={<EmptyState icon={Hash} title={`No posts with #${clean} yet`} text="Be the first to use this hashtag in a post." />}
      />
    </div>
  );
}
