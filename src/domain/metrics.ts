import type { SetValues, TrackingType, WorkoutDetail, WorkoutSet } from './types';

export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (reps <= 0 || weightKg <= 0) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export function isCompleted(s: WorkoutSet): boolean {
  return s.completedAt !== null;
}

/** Séries que contam para volume, recordes e gráficos. */
export function countsForStats(s: WorkoutSet): boolean {
  return isCompleted(s) && s.setType !== 'warmup';
}

export function setVolume(t: TrackingType, s: SetValues): number {
  if (t !== 'weight_reps' || s.weightKg === null || s.reps === null) return 0;
  return s.weightKg * s.reps;
}

export function workoutVolume(
  w: WorkoutDetail,
  trackingTypeOf: (exerciseId: string) => TrackingType | undefined,
): number {
  let total = 0;
  for (const ex of w.exercises) {
    const t = trackingTypeOf(ex.exerciseId);
    if (!t) continue;
    for (const s of ex.sets) if (countsForStats(s)) total += setVolume(t, s);
  }
  return total;
}

export function countCompletedSets(w: WorkoutDetail): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter(isCompleted).length, 0);
}

export function paceSecondsPerKm(distanceM: number, durationS: number): number | null {
  if (distanceM <= 0 || durationS <= 0) return null;
  return durationS / (distanceM / 1000);
}
