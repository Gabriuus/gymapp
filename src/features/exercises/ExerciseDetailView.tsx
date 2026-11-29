import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { PROGRESS_LABELS, progressMetricsFor, progressSeries, type ProgressMetric } from '@/domain/progress';
import type { UnitSystem } from '@/domain/types';
import { formatDistance, formatDuration, formatNumber, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import { formatSetValues } from '@/features/workout/set-fields';
import { AppText, Button, Card, Chip, ConfirmDialog, EmptyState, IconButton, LineChart, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { loadExerciseDetail } from './exercise-detail';
import { equipmentLabel, muscleLabel, TRACKING_LABELS } from './labels';

export interface ExerciseDetailViewProps {
  exerciseId: string;
  onClose: () => void;
  onEdit?: (exerciseId: string) => void;
}

function formatMetric(metric: ProgressMetric, value: number, unit: UnitSystem): string {
  switch (metric) {
    case 'e1rm':
    case 'max_weight':
    case 'volume':
      return formatWeight(value, unit);
    case 'max_reps':
      return `${formatNumber(value, 0)} reps`;
    case 'max_duration':
      return formatDuration(value);
    case 'max_distance':
      return formatDistance(value, unit);
    case 'best_pace':
      return unit === 'metric' ? `${formatDuration(value)} /km` : `${formatDuration(value * 1.609344)} /mi`;
  }
}

export function ExerciseDetailView({ exerciseId, onClose, onEdit }: ExerciseDetailViewProps) {
  const { repos } = useData();
  const detail = useLiveQuery((r) => loadExerciseDetail(r, exerciseId), [exerciseId]);
  const [metric, setMetric] = useState<ProgressMetric | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (detail.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const d = detail.data;
  if (!d) {
    return <EmptyState icon="alert-circle-outline" title="Exercício não encontrado" actionLabel="Voltar" onAction={onClose} />;
  }
  const { exercise, unit } = d;
  const metrics = progressMetricsFor(exercise.trackingType);
  const current = metric && metrics.includes(metric) ? metric : metrics[0];
  const series = progressSeries(exercise.trackingType, current, d.completed);

  const archive = async () => {
    try {
      await repos.exercises.archive(exercise.id);
      onClose();
    } catch {
      setFailure('Não foi possível arquivar o exercício.');
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Exercício</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header}>
      <View style={styles.titleBlock}>
        <AppText variant="title">{exercise.name}</AppText>
        <AppText tone="muted">{`${muscleLabel(exercise.primaryMuscle)} · ${equipmentLabel(exercise.equipment)} · ${TRACKING_LABELS[exercise.trackingType]}`}</AppText>
      </View>

      <Card>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {metrics.map((m) => (
            <Chip key={m} label={PROGRESS_LABELS[m]} selected={m === current} onPress={() => setMetric(m)} />
          ))}
        </ScrollView>
        <LineChart values={series.map((p) => p.value)} formatValue={(v) => formatMetric(current, v, unit)} />
      </Card>

      <AppText variant="caption" tone="muted">Recordes</AppText>
      <Card>
        {d.records.length === 0 ? (
          <AppText tone="muted">Ainda sem recordes</AppText>
        ) : (
          d.records.map((r) => (
            <View key={r.kind} style={styles.record}>
              <Ionicons name="trophy-outline" size={16} color={colors.warmup} />
              <AppText style={styles.flex}>{r.label}</AppText>
              <AppText variant="heading" tabular>{r.value}</AppText>
            </View>
          ))
        )}
      </Card>

      <AppText variant="caption" tone="muted">Últimas sessões</AppText>
      {d.sessions.length === 0 ? (
        <Card>
          <AppText tone="muted">Nenhuma série registrada ainda.</AppText>
        </Card>
      ) : (
        d.sessions.map((s) => (
          <Card key={s.workoutId}>
            <AppText variant="heading">{historyDateLabel(s.finishedAt)}</AppText>
            {s.sets.map((set) => (
              <AppText key={set.id} tone={set.setType === 'warmup' ? 'muted' : 'default'} tabular>
                {formatSetValues(exercise.trackingType, set, unit)}
              </AppText>
            ))}
          </Card>
        ))
      )}

      {failure && <AppText tone="danger">{failure}</AppText>}
      {exercise.userId !== null && exercise.archivedAt === null && (
        <>
          {onEdit ? <Button label="Editar exercício" variant="secondary" icon="create-outline" onPress={() => onEdit(exercise.id)} /> : null}
          <Button label="Arquivar exercício" variant="danger" icon="archive-outline" onPress={() => setConfirmArchive(true)} />
        </>
      )}

      <ConfirmDialog
        visible={confirmArchive}
        title="Arquivar exercício?"
        message="Ele some da lista e do seletor. O histórico dos treinos é mantido."
        confirmLabel="Arquivar"
        destructive
        onConfirm={() => {
          setConfirmArchive(false);
          void archive();
        }}
        onCancel={() => setConfirmArchive(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleBlock: { gap: 4 },
  chips: { gap: spacing.sm },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
