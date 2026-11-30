import { isCompleted } from './metrics';
import { byPosition, type RoutineSet, type SetValues, type WorkoutSet } from './types';

const pickValues = (s: SetValues): SetValues => ({
  weightKg: s.weightKg,
  reps: s.reps,
  durationS: s.durationS,
  distanceM: s.distanceM,
});

/**
 * Valores do último treino, indexados pela posição (rank) entre TODAS as séries do exercício.
 * Séries não concluídas viram null, para que o índice continue casando por posição.
 * Deve receber todas as séries do exercício anterior, concluídas ou não; passar só as
 * concluídas desalinha os índices.
 */
export function previousValues(sets: WorkoutSet[]): (SetValues | null)[] {
  return [...sets].sort(byPosition).map((s) => (isCompleted(s) ? pickValues(s) : null));
}

/** Alvo da rotina; `repsMax` só não é null quando o alvo é uma faixa ("8-12", spec §16.1). */
export type TargetValues = SetValues & { repsMax: number | null };

export function targetValues(s: RoutineSet): TargetValues {
  return {
    weightKg: s.targetWeightKg,
    reps: s.targetReps,
    durationS: s.targetDurationS,
    distanceM: s.targetDistanceM,
    repsMax: s.targetRepsMax,
  };
}

export function placeholderFor(index: number, previous: (SetValues | null)[], target: SetValues | null): SetValues | null {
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
