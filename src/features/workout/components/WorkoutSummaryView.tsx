import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, Card, EmptyState, ScreenContainer, type IconName } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { computeSummary } from '../summary';
import { NoteField } from './NoteField';

export interface WorkoutSummaryViewProps {
  workoutId: string;
  onDone: () => void;
}

export function WorkoutSummaryView({ workoutId, onDone }: WorkoutSummaryViewProps) {
  const { repos } = useData();
  const summary = useLiveQuery((r) => computeSummary(r, workoutId), [workoutId]);

  if (summary.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const s = summary.data;
  if (!s) {
    return (
      <View style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="Resumo indisponível" message="O treino não foi encontrado ou ainda não foi finalizado." actionLabel="Voltar" onAction={onDone} />
      </View>
    );
  }

  const withRecords = s.exercises.filter((e) => e.records.length > 0);
  return (
    <ScreenContainer footer={<View style={styles.footer}><Button label="Concluir" onPress={onDone} fullWidth /></View>}>
      <View style={styles.hero}>
        <View style={styles.trophy}>
          <Ionicons name="trophy" size={36} color={colors.warmup} />
        </View>
        <AppText variant="display" center>Treino concluído!</AppText>
        <AppText tone="muted" center>{s.name}</AppText>
      </View>

      <View style={styles.stats}>
        <StatTile icon="time-outline" label="Duração" value={formatDuration(s.durationS)} />
        <StatTile icon="barbell-outline" label="Volume" value={formatWeight(s.volumeKg, s.unit)} />
        <StatTile icon="checkmark-done-outline" label="Séries" value={String(s.completedSets)} />
      </View>

      <NoteField value={s.notes} accessibilityLabel="Notas do treino" placeholder="Notas do treino" onCommit={(text) => void repos.workouts.update(s.workoutId, { notes: text })} />

      <AppText variant="caption" tone="muted">{s.recordCount === 0 ? 'Recordes' : `Recordes (${s.recordCount})`}</AppText>
      {withRecords.length === 0 ? (
        <Card>
          <AppText tone="muted">Nenhum recorde desta vez. Continue firme!</AppText>
        </Card>
      ) : (
        withRecords.map((e) => (
          <Card key={e.exerciseId}>
            <AppText variant="heading">{e.name}</AppText>
            {e.records.map((r) => (
              <View key={r.kind} style={styles.record}>
                <Ionicons name="trophy-outline" size={16} color={colors.warmup} />
                <AppText style={styles.recordLabel}>{r.label}</AppText>
                <AppText variant="heading" tabular>{r.value}</AppText>
              </View>
            ))}
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

function StatTile({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <AppText variant="title" tabular>{value}</AppText>
      <AppText variant="caption" tone="muted">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  trophy: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(245,165,36,0.14)', alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.md, gap: spacing.xs, alignItems: 'flex-start' },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  recordLabel: { flex: 1 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.surfaceAlt },
});
