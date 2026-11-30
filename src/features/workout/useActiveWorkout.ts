import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '@/data/DataContext';
import type { Profile, RestTimerState } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { adjustRestEnd, restAfterCompletion, restEndsAtFrom } from '@/domain/rest';
import { countCompletedSets, workoutVolume } from '@/domain/metrics';
import type { Exercise, UnitSystem, WorkoutDetail, WorkoutSet } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import {
  buildExerciseVMs, completeSetPatch, fieldUpdatePatch, finishDecision, moveExerciseChanges,
  removeExerciseChanges, supersetChanges, uncompleteSetPatch,
  type ExerciseChange, type ExerciseVM, type FinishDecision, type SetOverrides, type TargetsSnapshot,
} from './active-logic';
import { nextSetType } from './set-fields';
import { discardWorkout, forgetTargets, loadInstructions, loadRoutineNotes, loadTargets, stopRestFor } from './start-workout';

interface ActiveData {
  workout: WorkoutDetail;
  profile: Profile;
  rest: RestTimerState | null;
  exercisesById: Map<string, Exercise>;
  previousSets: Record<string, WorkoutSet[]>;
  targets: TargetsSnapshot;
  previousNotes: Record<string, string | null>;
  instructions: Record<string, string>;
  routineNotes: string;
  exerciseNotes: Record<string, string>;
}

export interface ActiveWorkoutActions {
  /** ✓: conclui (aceitando placeholders e `overrides` digitados) ou desmarca. */
  toggleComplete(setId: string, overrides?: SetOverrides): Promise<void>;
  updateField(setId: string, field: SetField, value: number | null): Promise<void>;
  cycleSetType(setId: string): Promise<void>;
  addSet(workoutExerciseId: string): Promise<void>;
  removeSet(setId: string): Promise<void>;
  addExercises(exercises: Exercise[]): Promise<void>;
  removeExercise(workoutExerciseId: string): Promise<void>;
  moveExercise(workoutExerciseId: string, direction: -1 | 1): Promise<void>;
  toggleSuperset(workoutExerciseId: string): Promise<void>;
  /** Grava a nota do exercício (só se mudou). */
  updateExerciseNote(workoutExerciseId: string, text: string): Promise<void>;
  /** Grava a nota geral do treino (só se mudou). */
  updateWorkoutNotes(text: string): Promise<void>;
  adjustRest(deltaSeconds: number): Promise<void>;
  skipRest(): Promise<void>;
  /** A contagem chegou a zero na tela: limpa o descanso se o fim ainda é `restEndsAt`. */
  expireRest(restEndsAt: string): Promise<void>;
  finish(): Promise<FinishDecision>;
  discard(): Promise<void>;
}

export interface ActiveWorkoutState {
  /** true só até a primeira leitura. */
  loading: boolean;
  /** O treino não existe (descartado, apagado em outro aparelho, id inválido). */
  notFound: boolean;
  /** O treino já foi finalizado (aqui ou em outro aparelho): não é mais editável. */
  finished: boolean;
  workout: WorkoutDetail | null;
  /** Anotações gerais da rotina de origem ('' se não houver). */
  routineNotes: string;
  exercises: ExerciseVM[];
  stats: { volumeKg: number; completedSets: number };
  unit: UnitSystem;
  rest: RestTimerState | null;
  /** Erros de validação por id de série (campo destacado). */
  errors: Record<string, SetErrors>;
  actions: ActiveWorkoutActions;
}

/**
 * Liga a lógica pura do treino ativo aos repositórios. Toda ação grava na hora (spec §6.2: o estado é
 * salvo a cada alteração), então fechar o app no meio não perde nada. `now` é injetável nos testes.
 */
export function useActiveWorkout(workoutId: string, opts: { now?: () => Date } = {}): ActiveWorkoutState {
  const { repos } = useData();
  const notifier = useRestNotifier();
  const clock = opts.now ?? (() => new Date());
  const [errors, setErrors] = useState<Record<string, SetErrors>>({});
  // "Anterior" e exercícios só mudam quando OUTRO treino termina: cache por montagem da tela.
  const previousCache = useRef(new Map<string, WorkoutSet[]>());
  const exerciseCache = useRef(new Map<string, Exercise | null>());
  const noteCache = useRef(new Map<string, string | null>());
  // Guardas contra toque duplo: a tela só muda depois da re-leitura do banco.
  const pendingSets = useRef(new Set<string>());
  const restChain = useRef<Promise<void>>(Promise.resolve());
  const finishing = useRef<Promise<FinishDecision> | null>(null);

  const query = useLiveQuery(async (r): Promise<ActiveData | null> => {
    const workout = await r.workouts.get(workoutId);
    if (!workout) return null;
    const [profile, rest, targets, instructions, routineNotes, exerciseNotes] = await Promise.all([
      r.profile.get(), r.restTimer.get(), loadTargets(r, workout), loadInstructions(r, workout), loadRoutineNotes(r, workout),
      r.exerciseNotes.all(),
    ]);
    const ids = [...new Set(workout.exercises.map((e) => e.exerciseId))];
    for (const id of ids) {
      if (!exerciseCache.current.has(id)) exerciseCache.current.set(id, await r.exercises.get(id));
      if (!previousCache.current.has(id)) {
        previousCache.current.set(id, await r.stats.lastWorkoutSets(id, { excludeWorkoutId: workoutId }));
      }
      if (!noteCache.current.has(id)) noteCache.current.set(id, await r.stats.lastExerciseNote(id, { excludeWorkoutId: workoutId }));
    }
    const exercisesById = new Map<string, Exercise>();
    const previousSets: Record<string, WorkoutSet[]> = {};
    const previousNotes: Record<string, string | null> = {};
    for (const id of ids) {
      const exercise = exerciseCache.current.get(id);
      if (exercise) exercisesById.set(id, exercise);
      previousSets[id] = previousCache.current.get(id) ?? [];
      previousNotes[id] = noteCache.current.get(id) ?? null;
    }
    return { workout, profile, rest: rest?.workoutId === workoutId ? rest : null, exercisesById, previousSets, targets, previousNotes, instructions, routineNotes, exerciseNotes };
  }, [workoutId]);

  const data = query.data ?? null;
  const exercises = useMemo(() => (data ? buildExerciseVMs(data) : []), [data]);

  const findRow = (setId: string) => {
    for (const ex of exercises) {
      const row = ex.rows.find((r) => r.set.id === setId);
      if (row) return { ex, row };
    }
    return null;
  };

  const setSetErrors = (setId: string, value: SetErrors | null) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (value && Object.keys(value).length > 0) next[setId] = value;
      else delete next[setId];
      return next;
    });

  const applyChanges = async (changes: ExerciseChange[]) => {
    for (const c of changes) await repos.workouts.updateExercise(c.id, c.patch);
  };

  const scheduleRest = async (restEndsAt: string) => {
    await repos.restTimer.set({ workoutId, restEndsAt });
    await notifier.schedule(restEndsAt);
  };

  /** Enfileira as mudanças do descanso: cada uma parte do que a anterior gravou. */
  const serializeRest = (task: () => Promise<void>): Promise<void> => {
    const next = restChain.current.then(task);
    restChain.current = next.catch(() => undefined);
    return next;
  };

  const actions: ActiveWorkoutActions = {
    async toggleComplete(setId, overrides = {}) {
      const found = findRow(setId);
      if (!data || !found) return;
      // Toque repetido enquanto a gravação anterior desta série não terminou: ignora.
      if (pendingSets.current.has(setId)) return;
      pendingSets.current.add(setId);
      try {
        if (found.row.completed) {
          await repos.workouts.updateSet(setId, uncompleteSetPatch());
          // Desmarcar encerra o descanso deste treino (os valores da série ficam).
          await serializeRest(() => stopRestFor(repos, notifier, workoutId));
          return;
        }
        const result = completeSetPatch(found.ex.trackingType, found.row, overrides, clock());
        if (!result.ok) {
          setSetErrors(setId, result.errors);
          return;
        }
        setSetErrors(setId, null);
        await repos.workouts.updateSet(setId, result.patch);
        const seconds = restAfterCompletion(data.workout, setId, data.profile.defaultRestSeconds);
        if (seconds !== null && seconds > 0) {
          const endsAt = restEndsAtFrom(seconds, clock());
          await serializeRest(() => scheduleRest(endsAt));
        }
      } finally {
        pendingSets.current.delete(setId);
      }
    },

    async updateField(setId, field, value) {
      const found = findRow(setId);
      if (!found) return;
      const result = fieldUpdatePatch(found.ex.trackingType, found.row.set, field, value);
      const current: SetErrors = { ...(errors[setId] ?? {}) };
      if (!result.ok) {
        current[field] = result.error;
        setSetErrors(setId, current);
        return;
      }
      delete current[field];
      setSetErrors(setId, current);
      // Valor igual ao gravado: nada a gravar (evita escrita e evento de sync à toa).
      if (Object.keys(result.patch).length > 0) await repos.workouts.updateSet(setId, result.patch);
    },

    async cycleSetType(setId) {
      const found = findRow(setId);
      if (found) await repos.workouts.updateSet(setId, { setType: nextSetType(found.row.set.setType) });
    },

    async addSet(workoutExerciseId) {
      await repos.workouts.addSet(workoutExerciseId, { setType: 'normal' });
    },

    async removeSet(setId) {
      setSetErrors(setId, null);
      await repos.workouts.removeSet(setId);
    },

    async addExercises(picked) {
      for (const e of picked) await repos.workouts.addExercise(workoutId, { exerciseId: e.id, sets: [{ setType: 'normal' }] });
    },

    async removeExercise(workoutExerciseId) {
      if (!data) return;
      const changes = removeExerciseChanges(data.workout, workoutExerciseId);
      await repos.workouts.removeExercise(workoutExerciseId);
      await applyChanges(changes);
    },

    async moveExercise(workoutExerciseId, direction) {
      if (data) await applyChanges(moveExerciseChanges(data.workout, workoutExerciseId, direction));
    },

    async toggleSuperset(workoutExerciseId) {
      if (data) await applyChanges(supersetChanges(data.workout, workoutExerciseId));
    },

    adjustRest(deltaSeconds) {
      // Parte do fim gravado (não do que está na tela), em fila: dois +15s rápidos somam 30s.
      return serializeRest(async () => {
        const rest = await repos.restTimer.get();
        if (rest?.workoutId !== workoutId) return;
        const next = adjustRestEnd(rest.restEndsAt, deltaSeconds, clock());
        if (next === null) await stopRestFor(repos, notifier, workoutId);
        else await scheduleRest(next);
      });
    },

    skipRest() {
      return serializeRest(() => stopRestFor(repos, notifier, workoutId));
    },

    async expireRest(restEndsAt) {
      const current = await repos.restTimer.get();
      if (current?.workoutId === workoutId && current.restEndsAt === restEndsAt) await repos.restTimer.clear();
    },

    finish() {
      // Toque duplo: o segundo recebe a mesma decisão, sem gravar de novo.
      if (finishing.current) return finishing.current;
      const run = (async (): Promise<FinishDecision> => {
        if (!data) return 'confirm-discard';
        // Já finalizado (aqui ou em outro aparelho): não regrava `finishedAt`.
        if (data.workout.finishedAt !== null) return 'finish';
        const decision = finishDecision(data.workout);
        if (decision === 'confirm-discard') return decision;
        await serializeRest(() => stopRestFor(repos, notifier, workoutId));
        await repos.workouts.update(workoutId, { finishedAt: clock().toISOString() });
        forgetTargets(workoutId);
        return 'finish';
      })();
      finishing.current = run;
      // Depois de finalizar a guarda fica; libera se não gravou (pedir para descartar) ou se falhou.
      run.then(
        (decision) => {
          if (decision !== 'finish') finishing.current = null;
        },
        () => {
          finishing.current = null;
        },
      );
      return run;
    },

    async discard() {
      await discardWorkout(repos, notifier, workoutId);
    },

    async updateExerciseNote(workoutExerciseId, text) {
      const current = data?.workout.exercises.find((e) => e.id === workoutExerciseId)?.notes;
      if (current === undefined || current === text) return;
      await repos.workouts.updateExercise(workoutExerciseId, { notes: text });
    },

    async updateWorkoutNotes(text) {
      if (!data || data.workout.notes === text) return;
      await repos.workouts.update(workoutId, { notes: text });
    },
  };

  // Ao reabrir a tela ou recarregar o app, rearma o aviso de um descanso ainda em curso. É idempotente:
  // `schedule` substitui o aviso anterior.
  const restEndsAt = data?.rest?.restEndsAt ?? null;
  useEffect(() => {
    if (restEndsAt === null) return;
    if (new Date(restEndsAt).getTime() > clock().getTime()) void notifier.schedule(restEndsAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando o fim do descanso muda
  }, [restEndsAt, notifier]);

  // Só o que a renderização precisa; a duração é contada pelo cabeçalho (sem ler o relógio aqui).
  const stats = useMemo(
    () => (data
      ? {
        volumeKg: workoutVolume(data.workout, (id) => data.exercisesById.get(id)?.trackingType),
        completedSets: countCompletedSets(data.workout),
      }
      : { volumeKg: 0, completedSets: 0 }),
    [data],
  );

  return {
    loading: query.data === undefined,
    notFound: query.data === null,
    finished: (data?.workout.finishedAt ?? null) !== null,
    workout: data?.workout ?? null,
    routineNotes: data?.routineNotes ?? '',
    exercises,
    stats,
    unit: data?.profile.unitSystem ?? 'metric',
    rest: data?.rest ?? null,
    errors,
    actions,
  };
}
