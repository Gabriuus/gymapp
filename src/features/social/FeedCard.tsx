import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import type { FeedItem } from '@/services/social';
import { AppText, Card, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export function feedStatsLine(item: Pick<FeedItem, 'startedAt' | 'finishedAt' | 'volumeKg' | 'completedSets'>, unit: UnitSystem): string {
  const seconds = Math.max(0, Math.round((new Date(item.finishedAt).getTime() - new Date(item.startedAt).getTime()) / 1000));
  return `${formatDuration(seconds)} · ${formatWeight(item.volumeKg, unit)} · ${item.completedSets} ${item.completedSets === 1 ? 'série' : 'séries'}`;
}

export interface FeedCardProps {
  item: FeedItem;
  unit: UnitSystem;
  onOpen: () => void;
  onToggleLike: () => void;
  /** Quando presente, o nome do autor abre o perfil dele (spec §16.2). */
  onOpenAuthor?: () => void;
}

export function FeedCard({ item, unit, onOpen, onToggleLike, onOpenAuthor }: FeedCardProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir treino de ${item.authorName}`} onPress={onOpen}>
      <Card>
        <View style={styles.row}>
          {onOpenAuthor ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Abrir perfil de ${item.authorName}`} onPress={onOpenAuthor} style={styles.flex}>
              <AppText variant="heading" tone="primary">{item.authorName}</AppText>
            </Pressable>
          ) : (
            <AppText variant="heading" style={styles.flex}>{item.authorName}</AppText>
          )}
          <AppText tone="faint">{historyDateLabel(item.finishedAt)}</AppText>
        </View>
        <AppText variant="title">{item.name || 'Treino'}</AppText>
        <AppText tone="muted" tabular>{feedStatsLine(item, unit)}</AppText>
        {item.exerciseNames.length > 0 ? <AppText tone="muted" numberOfLines={2}>{item.exerciseNames.join(', ')}</AppText> : null}
        <View style={styles.row}>
          <IconButton
            icon={item.likedByMe ? 'heart' : 'heart-outline'}
            color={item.likedByMe ? colors.danger : colors.textMuted}
            accessibilityLabel={`${item.likedByMe ? 'Descurtir' : 'Curtir'} treino de ${item.authorName}`}
            onPress={onToggleLike}
          />
          <AppText tone="muted" tabular>{String(item.likeCount)}</AppText>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textMuted} />
          <AppText tone="muted" tabular>{String(item.commentCount)}</AppText>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
