import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { FeedItem } from '@/services/social';
import { AppText, Button, EmptyState, ScreenContainer } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { FeedCard } from './FeedCard';

export interface FeedViewProps {
  onOpenWorkout: (workoutId: string, authorName: string) => void;
  onOpenPeople: () => void;
  /** Muda quando a aba ganha foco: recarrega a primeira página. */
  refreshToken?: number;
  pageSize?: number;
}

export function FeedView({ onOpenWorkout, onOpenPeople, refreshToken = 0, pageSize = 20 }: FeedViewProps) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFirst = useCallback(async () => {
    try {
      setError(null);
      const page = await api.feed({ limit: pageSize });
      setItems(page);
      setHasMore(page.length === pageSize);
    } catch (e) {
      setError(onlineErrorMessage(e));
      setItems((current) => current ?? []);
    }
  }, [api, pageSize]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst, refreshToken]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const page = await api.feed({ limit: pageSize, before: { finishedAt: last.finishedAt, id: last.id } });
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

  return (
    <ScreenContainer>
      <View style={styles.top}>
        <Button label="Pessoas" icon="people-outline" variant="secondary" size="sm" onPress={onOpenPeople} />
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {items !== null && items.length === 0 && !error ? (
        <EmptyState icon="newspaper-outline" title="Seu feed está vazio" message="Siga pessoas para ver os treinos delas aqui." actionLabel="Encontrar pessoas" onAction={onOpenPeople} />
      ) : null}
      {(items ?? []).map((item) => (
        <FeedCard key={item.id} item={item} unit={unit} onOpen={() => onOpenWorkout(item.id, item.authorName)} onToggleLike={() => void toggleLike(item)} />
      ))}
      {hasMore ? <Button label="Carregar mais" variant="secondary" onPress={() => void loadMore()} loading={loadingMore} /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
