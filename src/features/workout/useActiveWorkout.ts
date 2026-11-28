import { useMemo, useRef, useState } from 'react';
import { useData } from '@/data/DataContext';
import type { Profile, RestTimerState } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { adjustRestEnd, restAfterCompletion, restEndsAtFrom } from '@/domain/rest';
import type { Exercise, UnitSystem, WorkoutDetail, WorkoutSet } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import {
  buildExerciseVMs, completeSetPatch, fieldUpdatePatch, finishDecision, headerStats, moveExerciseChanges,
  removeExerciseChanges, supersetChanges, uncompleteSetPatch,
  type ExerciseChange, type ExerciseVM, type FinishDecision, type SetOverrides, type TargetsSnapshot,
} from './active-logic';
import { nextSetType } from './set-fields';
import { discardWorkout, forgetTargets, loadTargets, stopRestFor } from './start-workout';

interface ActiveData {
  workout: WorkoutDetail;
  profile: Profile;
  rest: RestTimerState | null;
  exercisesById: Map<string, Exercise>;
  previousSets: Record<string, WorkoutSet[]>;
  targets: TargetsSnapshot;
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
  workout: WorkoutDetail | null;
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

  const query = useLiveQuery(async (r): Promise<ActiveData | null> => {
    const workout = await r.workouts.get(workoutId);
    if (!workout) return null;
    const [profile, rest, targets] = await Promise.all([r.profile.get(), r.restTimer.get(), loadTargets(r, workout)]);
    const ids = [...new Set(workout.exercises.map((e) => e.exerciseId))];
    for (const id of ids) {
      if (!exerciseCache.current.has(id)) exerciseCache.current.set(id, await r.exercises.get(id));
      if (!previousCache.current.has(id)) {
        previousCache.current.set(id, await r.stats.lastWorkoutSets(id, { excludeWorkoutId: workoutId }));
      }
    }
    const exercisesById = new Map<string, Exercise>();
    const previousSets: Record<string, WorkoutSet[]> = {};
    for (const id of ids) {
      const exercise = exerciseCache.current.get(id);
      if (exercise) exercisesById.set(id, exercise);
      previousSets[id] = previousCache.current.get(id) ?? [];
    }
    return { workout, profile, rest: rest?.workoutId === workoutId ? rest : null, exercisesById, previousSets, targets };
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

  const actions: ActiveWorkoutActions = {
    async toggleComplete(setId, overrides = {}) {
      const found = findRow(setId);
      if (!data || !found) return;
      if (found.row.completed) {
        await repos.workouts.updateSet(setId, uncompleteSetPatch());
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
      if (seconds !== null && seconds > 0) await scheduleRest(restEndsAtFrom(seconds, clock()));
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

    async adjustRest(deltaSeconds) {
      const rest = data?.rest;
      if (!rest) return;
      const next = adjustRestEnd(rest.restEndsAt, deltaSeconds, clock());
      if (next === null) await stopRestFor(repos, notifier, workoutId);
      else await scheduleRest(next);
    },

    async skipRest() {
      await stopRestFor(repos, notifier, workoutId);
    },

    async expireRest(restEndsAt) {
      const current = await repos.restTimer.get();
      if (current?.workoutId === workoutId && current.restEndsAt === restEndsAt) await repos.restTimer.clear();
    },

    async finish() {
      if (!data) return 'confirm-discard';
      const decision = finishDecision(data.workout);
      if (decision === 'confirm-discard') return decision;
      await stopRestFor(repos, notifier, workoutId);
      await repos.workouts.update(workoutId, { finishedAt: clock().toISOString() });
      forgetTargets(workoutId);
      return 'finish';
    },

    async discard() {
      await discardWorkout(repos, notifier, workoutId);
    },
  };

  const stats = data
    ? headerStats(data.workout, (id) => data.exercisesById.get(id)?.trackingType, clock())
    : { durationS: 0, volumeKg: 0, completedSets: 0 };

  return {
    loading: query.data === undefined,
    notFound: query.data === null,
    workout: data?.workout ?? null,
    exercises,
    stats: { volumeKg: stats.volumeKg, completedSets: stats.completedSets },
    unit: data?.profile.unitSystem ?? 'metric',
    rest: data?.rest ?? null,
    errors,
    actions,
  };
}
