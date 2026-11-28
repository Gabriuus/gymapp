import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Workout } from '@/domain/types';
import { formatDuration } from '@/domain/units';
import { elapsedSeconds } from '@/features/workout/active-logic';
import { AppText } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

export function ActiveWorkoutBanner({ workout, onResume, now }: { workout: Workout; onResume: () => void; now?: () => Date }) {
  const tick = useNow(1000, !now);
  const current = now ? now() : tick;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continuar treino em andamento"
      onPress={onResume}
      style={({ pressed }) => [styles.root, pressed && styles.pressed]}
    >
      <View style={styles.dot} />
      <View style={styles.text}>
        <AppText variant="caption" tone="primary">Treino em andamento</AppText>
        <AppText variant="heading" numberOfLines={1}>{workout.name || 'Treino'}</AppText>
      </View>
      <AppText variant="title" tone="primary" tabular>{formatDuration(elapsedSeconds(workout.startedAt, current))}</AppText>
      <Ionicons name="chevron-forward" size={20} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg,
    borderRadius: radii.card, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary,
  },
  pressed: { opacity: 0.85 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  text: { flex: 1, gap: 2 },
});
