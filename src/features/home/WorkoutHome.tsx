import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { Repos } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition, type RoutineDetail, type Workout, type WorkoutDetail } from '@/domain/types';
import { discardWorkout, startEmptyWorkout, startRoutineWorkout } from '@/features/workout/start-workout';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import { AppText, Button, Card, ConfirmDialog, EmptyState, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { ActiveWorkoutBanner } from './ActiveWorkoutBanner';
import { RoutineCard, type RoutineSummary } from './RoutineCard';

export interface WorkoutHomeProps {
  onOpenWorkout: (workoutId: string) => void;
  onNewRoutine: () => void;
  onEditRoutine: (routineId: string) => void;
  /** Relógio fixo para testes (nome do treino vazio e duração do banner). */
  now?: () => Date;
}

interface HomeData {
  active: WorkoutDetail | null;
  others: Workout[];
  routines: RoutineSummary[];
}

type StartRequest = { kind: 'empty' } | { kind: 'routine'; routineId: string };

export async function loadHome(repos: Repos): Promise<HomeData> {
  const [active, unfinished, routines, catalog] = await Promise.all([
    repos.workouts.getActive(),
    repos.workouts.listUnfinished(),
    repos.routines.list(),
    repos.exercises.list({ includeArchived: true }),
  ]);
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const details = await Promise.all(routines.map((r) => repos.routines.get(r.id)));
  const coaches = await Promise.all(routines.map((r) => repos.routines.coachOf(r.id)));
  const coachedIds = new Set(routines.filter((_, i) => coaches[i] !== null).map((r) => r.id));
  return {
    active,
    // Spec §5: o mais recente vai para o banner; os outros (de outros aparelhos) ficam listados.
    others: unfinished.filter((w) => w.id !== active?.id),
    routines: details
      .filter((d): d is RoutineDetail => d !== null)
      .map((d) => ({
        id: d.id,
        name: d.name,
        coached: coachedIds.has(d.id),
        exerciseNames: [...d.exercises].sort(byPosition).map((e) => names.get(e.exerciseId) ?? 'Exercício'),
      })),
  };
}

const startedLabel = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function WorkoutHome({ onOpenWorkout, onNewRoutine, onEditRoutine, now }: WorkoutHomeProps) {
  const { repos } = useData();
  const notifier = useRestNotifier();
  const home = useLiveQuery(loadHome, []);
  const [pending, setPending] = useState<StartRequest | null>(null);
  const [discarding, setDiscarding] = useState<Workout | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Guarda síncrona contra toque duplo: `busy` só desabilita os botões depois da próxima renderização.
  const starting = useRef(false);

  const start = async (request: StartRequest) => {
    setBusy(true);
    setMessage(null);
    try {
      const workout = request.kind === 'empty'
        ? await startEmptyWorkout(repos, now ? now() : new Date())
        : await startRoutineWorkout(repos, request.routineId);
      onOpenWorkout(workout.id);
    } catch {
      setMessage('Não foi possível iniciar o treino.');
    } finally {
      setBusy(false);
    }
  };

  /** Roda `task` se nenhum início estiver em andamento (a guarda é marcada antes de qualquer `await`). */
  const exclusive = async (task: () => Promise<void>) => {
    if (starting.current) return;
    starting.current = true;
    try {
      await task();
    } finally {
      starting.current = false;
    }
  };

  /** Spec §5: só um treino em andamento por vez na UI. Confere no banco, não no dado em tela. */
  const requestStart = (request: StartRequest) =>
    exclusive(async () => {
      let active: Workout | null;
      try {
        active = await repos.workouts.getActive();
      } catch {
        setMessage('Não foi possível iniciar o treino.');
        return;
      }
      if (active) {
        setPending(request);
        return;
      }
      await start(request);
    });

  const resumeCurrent = async () => {
    setPending(null);
    try {
      const active = await repos.workouts.getActive();
      if (active) onOpenWorkout(active.id);
    } catch {
      setMessage('Não foi possível abrir o treino.');
    }
  };

  const discardAndStart = () =>
    exclusive(async () => {
      const request = pending;
      setPending(null);
      if (!request) return;
      setMessage(null);
      try {
        const active = await repos.workouts.getActive();
        if (active) await discardWorkout(repos, notifier, active.id);
      } catch {
        setMessage('Não foi possível descartar o treino.');
        return;
      }
      await start(request);
    });

  const confirmDiscardOther = async () => {
    const workout = discarding;
    setDiscarding(null);
    if (!workout) return;
    try {
      await discardWorkout(repos, notifier, workout.id);
    } catch {
      setMessage('Não foi possível descartar o treino.');
    }
  };

  const data = home.data;
  const active = data?.active ?? null;

  return (
    <ScreenContainer>
      {active ? <ActiveWorkoutBanner workout={active} onResume={() => onOpenWorkout(active.id)} now={now} /> : null}

      <Button label="Iniciar treino vazio" icon="add-circle-outline" onPress={() => void requestStart({ kind: 'empty' })} disabled={busy} fullWidth />
      {message ? <AppText tone="danger">{message}</AppText> : null}

      <View style={styles.sectionHeader}>
        <AppText variant="title">Rotinas</AppText>
        <Button label="Nova rotina" icon="add" variant="ghost" size="sm" onPress={onNewRoutine} />
      </View>

      {data && data.routines.length === 0 ? (
        <EmptyState icon="clipboard-outline" title="Nenhuma rotina ainda" message="Monte uma rotina para iniciar seus treinos com um toque." actionLabel="Criar rotina" onAction={onNewRoutine} />
      ) : null}
      {data?.routines.map((routine) => (
        <RoutineCard
          key={routine.id}
          routine={routine}
          disabled={busy}
          onStart={() => void requestStart({ kind: 'routine', routineId: routine.id })}
          onEdit={() => onEditRoutine(routine.id)}
        />
      ))}

      {data && data.others.length > 0 ? (
        <View style={styles.others}>
          <AppText variant="caption" tone="muted">Treinos não finalizados</AppText>
          {data.others.map((w) => (
            <Card key={w.id}>
              <View style={styles.otherRow}>
                <View style={styles.otherText}>
                  <AppText variant="heading">{w.name || 'Treino'}</AppText>
                  <AppText variant="label" tone="muted">Iniciado em {startedLabel(w.startedAt)}</AppText>
                </View>
                <Button label="Abrir" size="sm" variant="secondary" accessibilityLabel={`Abrir ${w.name}`} onPress={() => onOpenWorkout(w.id)} />
                <IconButton icon="trash-outline" color={colors.danger} accessibilityLabel={`Descartar ${w.name}`} onPress={() => setDiscarding(w)} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <ConfirmDialog
        visible={pending !== null}
        title="Você já tem um treino em andamento"
        message="Retome o treino atual ou descarte-o para começar outro."
        confirmLabel="Retomar treino atual"
        onConfirm={() => void resumeCurrent()}
        secondaryLabel="Descartar e iniciar novo"
        onSecondary={() => void discardAndStart()}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        visible={discarding !== null}
        title="Descartar treino?"
        message="Tudo o que foi registrado nele será apagado."
        confirmLabel="Descartar"
        destructive
        onConfirm={() => void confirmDiscardOther()}
        onCancel={() => setDiscarding(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  others: { gap: spacing.sm, marginTop: spacing.md },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  otherText: { flex: 1, gap: 2 },
});
