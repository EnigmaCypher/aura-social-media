import { useCallback, useEffect } from 'react';
import PostCard from './PostCard';
import { EmptyState, ErrorState, LoadMore, PostSkeleton, Spinner } from './ui';
import { usePaginated } from '../lib/hooks';

/**
 * Infinite list of posts.
 * - fetchPage(cursor) => { items, nextCursor }
 * - cacheKey: change to reload
 * - controller: optional ref that receives { prepend, reload }
 * - listenForNewPosts: prepend posts created by the signed-in user
 */
export default function Feed({ fetchPage, cacheKey, empty, controller, listenForNewPosts = false, onFirstPage }) {
  const { items, loading, hasMore, error, loadMore, reset, setItems, retry, extra } = usePaginated(fetchPage, cacheKey);

  const prepend = useCallback((post) => {
    setItems((list) => (list.some((p) => p.id === post.id) ? list : [post, ...list]));
  }, [setItems]);

  useEffect(() => {
    if (controller) controller.current = { prepend, reload: reset };
  }, [controller, prepend, reset]);

  useEffect(() => {
    if (extra && onFirstPage) onFirstPage(extra);
  }, [extra, onFirstPage]);

  useEffect(() => {
    if (!listenForNewPosts) return undefined;
    const onCreated = (e) => prepend(e.detail);
    window.addEventListener('aura:post-created', onCreated);
    return () => window.removeEventListener('aura:post-created', onCreated);
  }, [listenForNewPosts, prepend]);

  const onDeleted = useCallback((id) => setItems((list) => list.filter((p) => p.id !== id)), [setItems]);

  if (!items.length && loading) {
    return (
      <div className="feed">
        <PostSkeleton count={3} />
      </div>
    );
  }
  if (!items.length && error) return <ErrorState message={error} onRetry={retry} />;
  if (!items.length && !hasMore) return empty || <EmptyState title="Nothing here yet" />;

  return (
    <div className="feed">
      {items.map((post) => (
        <PostCard key={post.id} post={post} onDeleted={onDeleted} />
      ))}
      {error && <ErrorState message={error} onRetry={retry} />}
      {hasMore && !error && (
        <>
          <LoadMore onVisible={loadMore} disabled={loading} version={items.length} />
          <div className="feed-loading">{loading && <Spinner />}</div>
        </>
      )}
      {!hasMore && items.length > 4 && <div className="feed-end">You’re all caught up ✨</div>}
    </div>
  );
}
