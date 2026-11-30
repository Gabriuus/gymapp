import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { FeedCursor } from '@/services/social';
import { AppText, Button, EmptyState, ScreenContainer } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { FeedCard } from './FeedCard';
import { usePagedFeed } from './usePagedFeed';

export interface FeedViewProps {
  onOpenWorkout: (workoutId: string, authorName: string) => void;
  onOpenPeople: () => void;
  onOpenPerson: (userId: string) => void;
  /** Muda quando a aba ganha foco: recarrega a primeira página. */
  refreshToken?: number;
  pageSize?: number;
}

export function FeedView({ onOpenWorkout, onOpenPeople, onOpenPerson, refreshToken = 0, pageSize = 20 }: FeedViewProps) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const fetchPage = useCallback((opts: { limit: number; before?: FeedCursor }) => api.feed(opts), [api]);
  const { items, hasMore, loadingMore, error, loadMore, toggleLike } = usePagedFeed(fetchPage, pageSize, refreshToken);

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
        <FeedCard key={item.id} item={item} unit={unit} onOpen={() => onOpenWorkout(item.id, item.authorName)} onToggleLike={() => void toggleLike(item)} onOpenAuthor={() => onOpenPerson(item.userId)} />
      ))}
      {hasMore ? <Button label="Carregar mais" variant="secondary" onPress={() => void loadMore()} loading={loadingMore} /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
