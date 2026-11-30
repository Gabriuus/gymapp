import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Button, Card, ConfirmDialog, EmptyState, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useActiveWorkout } from '../useActiveWorkout';
import { ExerciseCard } from './ExerciseCard';
import { NoteField } from './NoteField';
import { RestBar } from './RestBar';
import { SetTypeLegendButton } from './SetTypeLegend';
import { WorkoutHeader } from './WorkoutHeader';

export interface ActiveWorkoutViewProps {
  workoutId: string;
  onFinished: (workoutId: string) => void;
  onDiscarded: () => void;
  onMinimize: () => void;
  /** Relógio fixo para testes. */
  now?: () => Date;
}

/** Falhas de gravação aparecem no console; a próxima leitura do banco mostra o estado real. */
const run = (p: Promise<unknown>) => {
  p.catch((e: unknown) => console.warn('[treino] falha ao salvar', e));
};

export function ActiveWorkoutView({ workoutId, onFinished, onDiscarded, onMinimize, now }: ActiveWorkoutViewProps) {
  const state = useActiveWorkout(workoutId, { now });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dialog, setDialog] = useState<'empty' | 'discard' | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Saindo da tela (depois de descartar ou finalizar): spinner em vez de "não encontrado"/"finalizado".
  const [leaving, setLeaving] = useState(false);
  const finishingRef = useRef(false);
  const firstTime = useLiveQuery(async (r) => (await r.workouts.listFinished({ limit: 1 })).length === 0, []);

  // Enquanto finaliza, o treino pode aparecer como finalizado antes da navegação: mostra o spinner.
  if (state.loading || leaving || (state.finished && finishing)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const workout = state.workout;
  if (workout && state.finished) {
    return (
      <View style={styles.center}>
        <EmptyState icon="checkmark-circle-outline" title="Treino já finalizado" message="Ele não pode mais ser editado." actionLabel="Ver resumo" onAction={() => onFinished(workoutId)} />
      </View>
    );
  }
  if (!workout) {
    return (
      <View style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="Treino não encontrado" message="Ele pode ter sido finalizado ou descartado em outro aparelho." actionLabel="Voltar" onAction={onMinimize} />
      </View>
    );
  }

  const finish = async () => {
    // Toque duplo: o segundo toque não navega de novo.
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    try {
      const decision = await state.actions.finish();
      if (decision === 'confirm-discard') {
        setDialog('empty');
      } else {
        setLeaving(true);
        onFinished(workoutId);
      }
    } finally {
      finishingRef.current = false;
      setFinishing(false);
    }
  };

  const discard = async () => {
    setDialog(null);
    setLeaving(true);
    try {
      await state.actions.discard();
    } catch (e) {
      setLeaving(false);
      throw e;
    }
    onDiscarded();
  };

  const { actions } = state;
  return (
    <View style={styles.root}>
      <WorkoutHeader
        name={workout.name || 'Treino'}
        startedAt={workout.startedAt}
        volumeKg={state.stats.volumeKg}
        completedSets={state.stats.completedSets}
        unit={state.unit}
        finishing={finishing}
        onFinish={() => run(finish())}
        onMinimize={onMinimize}
        now={now}
      />
      <ScreenContainer>
        {firstTime.data ? (
          <Card>
            <AppText variant="heading">Dica</AppText>
            <AppText tone="muted">Toque no ✓ para concluir a série com os valores mostrados. Toque no número da série para marcar aquecimento (A), drop set (D) ou falha (F).</AppText>
          </Card>
        ) : null}
        {state.routineNotes ? (
          <Card>
            <AppText variant="caption" tone="muted">Anotações da rotina</AppText>
            <AppText>{state.routineNotes}</AppText>
          </Card>
        ) : null}
        <NoteField value={workout.notes} accessibilityLabel="Notas do treino" placeholder="Notas do treino (como você está, o que ajustar…)" onCommit={(text) => run(actions.updateWorkoutNotes(text))} />
        {state.exercises.length === 0 ? (
          <EmptyState icon="barbell-outline" title="Treino vazio" message="Adicione o primeiro exercício para começar." />
        ) : null}
        {state.exercises.map((ex) => {
          const id = ex.workoutExercise.id;
          return (
            <ExerciseCard
              key={id}
              vm={ex}
              unit={state.unit}
              errors={state.errors}
              onToggleComplete={(setId, overrides) => run(actions.toggleComplete(setId, overrides))}
              onUpdateField={(setId, field, value) => run(actions.updateField(setId, field, value))}
              onCycleType={(setId) => run(actions.cycleSetType(setId))}
              onAddSet={() => run(actions.addSet(id))}
              onRemoveSet={(setId) => run(actions.removeSet(setId))}
              onMove={(direction) => run(actions.moveExercise(id, direction))}
              onToggleSuperset={() => run(actions.toggleSuperset(id))}
              onRemove={() => run(actions.removeExercise(id))}
              onUpdateNote={(text) => run(actions.updateExerciseNote(id, text))}
            />
          );
        })}
        <Button label="Adicionar exercício" icon="add" variant="secondary" onPress={() => setPickerOpen(true)} fullWidth />
        <Button label="Descartar treino" icon="trash-outline" variant="ghost" onPress={() => setDialog('discard')} fullWidth />
        <SetTypeLegendButton />
      </ScreenContainer>
      {state.rest ? (
        <RestBar
          restEndsAt={state.rest.restEndsAt}
          now={now}
          onAdjust={(delta) => run(actions.adjustRest(delta))}
          onSkip={() => run(actions.skipRest())}
          onExpired={(endsAt) => run(actions.expireRest(endsAt))}
        />
      ) : null}
      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={(picked) => {
          setPickerOpen(false);
          run(actions.addExercises(picked));
        }}
      />
      <ConfirmDialog
        visible={dialog === 'empty'}
        title="Nenhuma série concluída"
        message="Quer descartar este treino?"
        confirmLabel="Descartar"
        destructive
        cancelLabel="Continuar treinando"
        onConfirm={() => run(discard())}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        visible={dialog === 'discard'}
        title="Descartar treino?"
        message="Tudo o que foi registrado neste treino será apagado."
        confirmLabel="Descartar"
        destructive
        onConfirm={() => run(discard())}
        onCancel={() => setDialog(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
});
