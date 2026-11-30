import { useMemo, useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition, type Exercise, type RoutineDetail } from '@/domain/types';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { appNewId } from '@/services/ids';
import { SetTypeLegendButton } from '@/features/workout/components/SetTypeLegend';
import { AppText, Button, ConfirmDialog, EmptyState, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { addExercisesAction, nextRoutinePosition, normalizeDraft, routineDraftReducer, validateDraft } from './routine-draft';
import { RoutineExerciseCard } from './RoutineExerciseCard';

export interface RoutineEditorProps {
  initial: RoutineDetail;
  isNew: boolean;
  onSaved: () => void;
  onCancel: () => void;
  onDeleted: () => void;
  newId?: () => string;
}

export function RoutineEditor({ initial, isNew, onSaved, onCancel, onDeleted, newId = appNewId }: RoutineEditorProps) {
  const { repos } = useData();
  const [draft, dispatch] = useReducer(routineDraftReducer, initial, normalizeDraft);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const catalog = useLiveQuery((r) => r.exercises.list({ includeArchived: true }), []);
  const profile = useLiveQuery((r) => r.profile.get(), []);
  const byId = useMemo(() => new Map((catalog.data ?? []).map((e) => [e.id, e])), [catalog.data]);
  const unit = profile.data?.unitSystem ?? 'metric';
  const exercises = [...draft.exercises].sort(byPosition);

  const save = async () => {
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const position = isNew ? nextRoutinePosition(await repos.routines.list()) : draft.position;
      await repos.routines.save(normalizeDraft({ ...draft, name: draft.name.trim(), position }));
      onSaved();
    } catch {
      setError('Não foi possível salvar a rotina.');
      setSaving(false);
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    try {
      await repos.routines.delete(draft.id);
    } catch {
      setError('Não foi possível excluir a rotina.');
      return;
    }
    onDeleted();
  };

  const addPicked = (picked: Exercise[]) => {
    setPickerOpen(false);
    dispatch(addExercisesAction(picked.map((e) => e.id), newId));
  };

  const header = (
    <View style={styles.topBar}>
      <Button label="Cancelar" variant="ghost" size="sm" onPress={onCancel} />
      <AppText variant="heading" center style={styles.topTitle}>{isNew ? 'Nova rotina' : 'Editar rotina'}</AppText>
      <Button label="Salvar" size="sm" onPress={() => void save()} loading={saving} />
    </View>
  );

  return (
    <View style={styles.root}>
      <ScreenContainer header={header}>
        <TextField
          label="Nome"
          placeholder="Ex.: Treino A — Peito e tríceps"
          accessibilityLabel="Nome da rotina"
          value={draft.name}
          onChangeText={(name) => dispatch({ type: 'rename', name })}
        />
        <TextField
          label="Anotações"
          placeholder="Ex.: foco em técnica, descanso maior no supino"
          accessibilityLabel="Anotações da rotina"
          value={draft.notes}
          onChangeText={(notes) => dispatch({ type: 'setRoutineNotes', notes })}
          multiline
        />
        <SetTypeLegendButton />
        {error ? <AppText tone="danger">{error}</AppText> : null}
        {exercises.length === 0 ? (
          <EmptyState icon="barbell-outline" title="Sem exercícios" message="Adicione os exercícios desta rotina." />
        ) : (
          exercises.map((e, i) => (
            <RoutineExerciseCard
              key={e.id}
              routineExercise={e}
              exercise={byId.get(e.exerciseId) ?? null}
              unit={unit}
              isFirst={i === 0}
              isLast={i === exercises.length - 1}
              linkedWithNext={e.supersetGroup !== null && exercises[i + 1]?.supersetGroup === e.supersetGroup}
              dispatch={dispatch}
              newId={newId}
            />
          ))
        )}
        <Button label="Adicionar exercício" icon="add" variant="secondary" onPress={() => setPickerOpen(true)} fullWidth />
        {!isNew ? <Button label="Excluir rotina" icon="trash-outline" variant="danger" onPress={() => setConfirmDelete(true)} fullWidth /> : null}
      </ScreenContainer>
      <ExercisePicker visible={pickerOpen} onClose={() => setPickerOpen(false)} onConfirm={addPicked} />
      <ConfirmDialog
        visible={confirmDelete}
        title="Excluir rotina?"
        message="Os treinos já feitos com ela continuam no histórico."
        confirmLabel="Excluir"
        destructive
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt,
  },
  topTitle: { flex: 1 },
});
