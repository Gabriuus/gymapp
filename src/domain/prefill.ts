import { isCompleted } from './metrics';
import { byPosition, type RoutineSet, type SetValues, type WorkoutSet } from './types';

const pickValues = (s: SetValues): SetValues => ({
  weightKg: s.weightKg,
  reps: s.reps,
  durationS: s.durationS,
  distanceM: s.distanceM,
});

/** Valores do último treino, indexados pela ordem das séries concluídas. */
export function previousValues(sets: WorkoutSet[]): SetValues[] {
  return [...sets].filter(isCompleted).sort(byPosition).map(pickValues);
}

export function targetValues(s: RoutineSet): SetValues {
  return {
    weightKg: s.targetWeightKg,
    reps: s.targetReps,
    durationS: s.targetDurationS,
    distanceM: s.targetDistanceM,
  };
}

export function placeholderFor(index: number, previous: SetValues[], target: SetValues | null): SetValues | null {
  return previous[index] ?? target ?? null;
}

export function resolveForCompletion(input: SetValues, placeholder: SetValues | null): SetValues {
  return {
    weightKg: input.weightKg ?? placeholder?.weightKg ?? null,
    reps: input.reps ?? placeholder?.reps ?? null,
    durationS: input.durationS ?? placeholder?.durationS ?? null,
    distanceM: input.distanceM ?? placeholder?.distanceM ?? null,
  };
}
