import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, Card, EmptyState, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { HISTORY_PAGE_SIZE, historyDateLabel, loadHistory, monthLabel, type HistoryItem } from './history-data';

export interface HistoryListViewProps {
  onOpen: (workoutId: string) => void;
}

export function HistoryListView({ onOpen }: HistoryListViewProps) {
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE);
  const page = useLiveQuery((r) => loadHistory(r, limit), [limit]);
  const profile = useLiveQuery((r) => r.profile.get(), []);

  if (page.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (page.data.items.length === 0) {
    return (
      <ScreenContainer>
        <EmptyState icon="calendar-outline" title="Nenhum treino ainda" message="Os treinos finalizados aparecem aqui." />
      </ScreenContainer>
    );
  }

  const unit = profile.data?.unitSystem ?? 'metric';
  const groups: { month: string; items: HistoryItem[] }[] = [];
  for (const item of page.data.items) {
    const month = monthLabel(item.finishedAt);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }

  return (
    <ScreenContainer>
      {groups.map((g) => (
        <View key={g.month} style={styles.group}>
          <AppText variant="caption" tone="muted">{g.month}</AppText>
          {g.items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Abrir treino ${item.name} de ${historyDateLabel(item.finishedAt)}`}
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Card>
                <View style={styles.titleRow}>
                  <AppText variant="heading" style={styles.flex}>{item.name}</AppText>
                  <AppText tone="muted">{historyDateLabel(item.finishedAt)}</AppText>
                </View>
                <View style={styles.stats}>
                  <Stat icon="time-outline" text={formatDuration(item.durationS)} />
                  <Stat icon="barbell-outline" text={formatWeight(item.volumeKg, unit)} />
                  <Stat icon="checkmark-done-outline" text={`${item.completedSets} séries`} />
                  {item.recordCount > 0 && (
                    <View style={styles.stat}>
                      <Ionicons name="trophy" size={14} color={colors.warmup} />
                      <AppText tone="warmup">{item.recordCount === 1 ? '1 recorde' : `${item.recordCount} recordes`}</AppText>
                    </View>
                  )}
                </View>
                {item.exerciseNames.map((name) => (
                  <AppText key={name} tone="muted" numberOfLines={1}>{name}</AppText>
                ))}
              </Card>
            </Pressable>
          ))}
        </View>
      ))}
      {page.data.hasMore && <Button label="Carregar mais" variant="secondary" onPress={() => setLimit((l) => l + HISTORY_PAGE_SIZE)} />}
    </ScreenContainer>
  );
}

function Stat({ icon, text }: { icon: 'time-outline' | 'barbell-outline' | 'checkmark-done-outline'; text: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={14} color={colors.textMuted} />
      <AppText tone="muted" tabular>{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  group: { gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.85 },
});
