import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { WorkoutSetPatch } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition } from '@/domain/types';
import type { SetField } from '@/domain/validation';
import { formatDuration, formatWeight } from '@/domain/units';
import { nextSetType, setBadges } from '@/features/workout/set-fields';
import { appNewId } from '@/services/ids';
import { AppText, Button, Card, ConfirmDialog, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { historyDateLabel } from './history-data';
import { loadHistoryDetail, saveWorkoutAsRoutine } from './history-detail';
import { HistorySetRow } from './HistorySetRow';

export interface HistoryDetailViewProps {
  workoutId: string;
  onClose: () => void;
  onDeleted: () => void;
  onRoutineCreated: (routineId: string) => void;
  /** Gerador de id (testes); padrão: expo-crypto. */
  newId?: () => string;
}

export function HistoryDetailView({ workoutId, onClose, onDeleted, onRoutineCreated, newId = appNewId }: HistoryDetailViewProps) {
  const { repos, readOnly } = useData();
  const detail = useLiveQuery((r) => loadHistoryDetail(r, workoutId), [workoutId]);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);

  if (detail.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const d = detail.data;
  if (!d) {
    return <EmptyState icon="alert-circle-outline" title="Treino não encontrado" message="Ele pode ter sido excluído." actionLabel="Voltar" onAction={onClose} />;
  }
  const { workout, summary, exercises, unit } = d;

  const run = async (action: () => Promise<void>, failure: string) => {
    try {
      setMessage(null);
      await action();
    } catch {
      setMessage(failure);
    }
  };

  const commitName = () => {
    const name = nameDraft?.trim();
    setNameDraft(null);
    if (name && name !== workout.name) void run(() => repos.workouts.update(workout.id, { name }), 'Não foi possível salvar o nome.');
  };
  const commitNotes = () => {
    const notes = notesDraft;
    setNotesDraft(null);
    if (notes !== null && notes !== workout.notes) void run(() => repos.workouts.update(workout.id, { notes }), 'Não foi possível salvar as notas.');
  };

  const remove = () =>
    run(async () => {
      setBusy(true);
      await repos.workouts.delete(workout.id);
      onDeleted();
    }, 'Não foi possível excluir o treino.').finally(() => setBusy(false));

  const saveAsRoutine = () =>
    run(async () => {
      setBusy(true);
      onRoutineCreated(await saveWorkoutAsRoutine(repos, workout, newId));
    }, 'Não foi possível criar a rotina.').finally(() => setBusy(false));

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Detalhe do treino</AppText>
      {readOnly ? null : <Button label={editing ? 'Concluir' : 'Editar'} size="sm" variant={editing ? 'primary' : 'secondary'} onPress={() => setEditing((e) => !e)} />}
    </View>
  );

  return (
    <ScreenContainer header={header}>
      {editing ? (
        <>
          <TextField label="Nome" accessibilityLabel="Nome do treino" value={nameDraft ?? workout.name} onChangeText={setNameDraft} onBlur={commitName} />
          <TextField label="Notas" accessibilityLabel="Notas do treino" value={notesDraft ?? workout.notes} onChangeText={setNotesDraft} onBlur={commitNotes} multiline />
        </>
      ) : (
        <View style={styles.titleBlock}>
          <AppText variant="title">{workout.name || 'Treino'}</AppText>
          <AppText tone="muted">{historyDateLabel(workout.finishedAt ?? workout.startedAt)}</AppText>
          {workout.notes !== '' && <AppText tone="muted">{workout.notes}</AppText>}
        </View>
      )}

      <View style={styles.stats}>
        <AppText tabular>{formatDuration(summary.durationS)}</AppText>
        <AppText tabular>{formatWeight(summary.volumeKg, unit)}</AppText>
        <AppText tabular>{summary.completedSets} séries</AppText>
      </View>

      {summary.exercises.filter((e) => e.records.length > 0).map((e) => (
        <Card key={`rec-${e.exerciseId}`} accentColor={colors.warmup}>
          {e.records.map((r) => (
            <View key={r.kind} style={styles.record}>
              <Ionicons name="trophy" size={14} color={colors.warmup} />
              <AppText style={styles.flex}>{`${e.name} · ${r.label}`}</AppText>
              <AppText variant="heading" tabular>{r.value}</AppText>
            </View>
          ))}
        </Card>
      ))}

      {[...workout.exercises].sort(byPosition).map((we) => {
        const exercise = exercises.get(we.exerciseId);
        const name = exercise?.name ?? 'Exercício indisponível';
        const sets = [...we.sets].sort(byPosition);
        const badges = setBadges(sets.map((s) => s.setType));
        return (
          <Card key={we.id}>
            <AppText variant="heading">{name}</AppText>
            {exercise &&
              sets.map((s, i) => (
                <HistorySetRow
                  key={s.id}
                  set={s}
                  badge={badges[i]}
                  index={i}
                  exerciseName={name}
                  trackingType={exercise.trackingType}
                  unit={unit}
                  editing={editing}
                  onCycleType={() => void run(() => repos.workouts.updateSet(s.id, { setType: nextSetType(s.setType) }), 'Não foi possível alterar a série.')}
                  onToggleComplete={() =>
                    void run(
                      () => repos.workouts.updateSet(s.id, { completedAt: s.completedAt === null ? (workout.finishedAt ?? new Date().toISOString()) : null }),
                      'Não foi possível alterar a série.',
                    )
                  }
                  onCommit={(field: SetField, value) => void run(() => repos.workouts.updateSet(s.id, { [field]: value } as WorkoutSetPatch), 'Não foi possível salvar o valor.')}
                />
              ))}
          </Card>
        );
      })}

      {message && <AppText tone="danger">{message}</AppText>}
      {readOnly ? null : (
        <>
          <Button label="Salvar como rotina" variant="secondary" icon="copy-outline" onPress={() => void saveAsRoutine()} disabled={busy} />
          <Button label="Excluir treino" variant="danger" icon="trash-outline" onPress={() => setConfirmDelete(true)} disabled={busy} />
        </>
      )}

      <ConfirmDialog
        visible={confirmDelete}
        title="Excluir treino?"
        message="O treino e todas as séries serão apagados. Isso não pode ser desfeito."
        confirmLabel="Excluir"
        destructive
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleBlock: { gap: 4 },
  stats: { flexDirection: 'row', gap: spacing.lg },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
