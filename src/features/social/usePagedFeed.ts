import { useCallback, useEffect, useState } from 'react';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { FeedCursor, FeedItem } from '@/services/social';

export type FetchFeedPage = (opts: { limit: number; before?: FeedCursor }) => Promise<FeedItem[]>;

/**
 * Lista de treinos paginada por cursor, com curtida otimista (desfeita se falhar). Usada pelo Feed
 * e pelo perfil da pessoa. `fetchPage` deve ser memoizado (muda → recarrega a primeira página).
 */
export function usePagedFeed(fetchPage: FetchFeedPage, pageSize: number, refreshToken = 0) {
  const api = useOnlineApi();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFirst = useCallback(async () => {
    try {
      setError(null);
      const page = await fetchPage({ limit: pageSize });
      setItems(page);
      setHasMore(page.length === pageSize);
    } catch (e) {
      setError(onlineErrorMessage(e));
      setItems((current) => current ?? []);
    }
  }, [fetchPage, pageSize]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst, refreshToken]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage({ limit: pageSize, before: { finishedAt: last.finishedAt, id: last.id } });
      setItems((current) => [...(current ?? []), ...page]);
      setHasMore(page.length === pageSize);
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleLike = async (item: FeedItem) => {
    const liked = !item.likedByMe;
    const patch = (likedByMe: boolean, delta: number) =>
      setItems((current) => (current ?? []).map((i) => (i.id === item.id ? { ...i, likedByMe, likeCount: i.likeCount + delta } : i)));
    patch(liked, liked ? 1 : -1);
    try {
      await api.setLike(item.id, liked);
    } catch (e) {
      patch(item.likedByMe, liked ? -1 : 1);
      setError(onlineErrorMessage(e));
    }
  };

  return { items, hasMore, loadingMore, error, loadMore, toggleLike };
}
