import { StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';
import { elapsedSeconds } from '../active-logic';

export interface WorkoutHeaderProps {
  name: string;
  startedAt: string;
  volumeKg: number;
  completedSets: number;
  unit: UnitSystem;
  finishing: boolean;
  onFinish: () => void;
  onMinimize: () => void;
  now?: () => Date;
}

export function WorkoutHeader({ name, startedAt, volumeKg, completedSets, unit, finishing, onFinish, onMinimize, now }: WorkoutHeaderProps) {
  const tick = useNow(1000, !now);
  const current = now ? now() : tick;
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <View style={styles.top}>
          <IconButton icon="chevron-down" accessibilityLabel="Minimizar treino" onPress={onMinimize} color={colors.text} size={24} />
          <AppText variant="heading" numberOfLines={1} style={styles.name}>{name}</AppText>
          <Button label="Finalizar" size="sm" onPress={onFinish} loading={finishing} />
        </View>
        <View style={styles.stats}>
          <Stat label="Duração" value={formatDuration(elapsedSeconds(startedAt, current))} highlight />
          <Stat label="Volume" value={formatWeight(volumeKg, unit)} />
          <Stat label="Séries" value={String(completedSets)} />
        </View>
      </View>
    </View>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" tone="muted">{label}</AppText>
      <AppText variant="heading" tabular tone={highlight ? 'primary' : 'default'}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1 },
  stats: { flexDirection: 'row', paddingHorizontal: spacing.sm },
  stat: { flex: 1, gap: 2 },
});
