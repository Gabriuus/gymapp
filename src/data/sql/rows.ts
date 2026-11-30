import type {
  Exercise, RoutineSet, SetType, TrackingType, Workout, WorkoutExercise, WorkoutSet,
} from '@/domain/types';
import { toCanonicalIso, toCanonicalIsoOrNull } from './timestamps';

export interface ExerciseRow {
  id: string; user_id: string | null; name: string; tracking_type: string; primary_muscle: string;
  secondary_muscles: string | null; equipment: string; archived_at: string | null; image_url: string | null;
}
export interface RoutineRow { id: string; name: string; notes: string | null; position: number }
export interface RoutineExerciseRow {
  id: string; routine_id: string; exercise_id: string; position: number;
  superset_group: number | null; rest_seconds: number | null; notes: string | null;
}
export interface RoutineSetRow {
  id: string; routine_exercise_id: string; position: number; set_type: string;
  target_weight_kg: number | null; target_reps: number | null; target_reps_max: number | null; target_duration_s: number | null; target_distance_m: number | null;
}
export interface WorkoutRow {
  id: string; routine_id: string | null; name: string | null; notes: string | null; started_at: string; finished_at: string | null;
}
export interface WorkoutExerciseRow {
  id: string; workout_id: string; exercise_id: string; position: number;
  superset_group: number | null; rest_seconds: number | null; notes: string | null;
}
export interface WorkoutSetRow {
  id: string; workout_exercise_id: string; position: number; set_type: string;
  weight_kg: number | null; reps: number | null; duration_s: number | null; distance_m: number | null;
  rpe: number | null; completed_at: string | null;
}

/**
 * JSON (gravado pelo app; o sync também entrega arrays como JSON) ou literal de array do Postgres
 * `{a,b}`. Esse segundo ramo é só um fallback ingênuo: não trata aspas com vírgula nem escapes.
 */
export function parseList(value: string | null): string[] {
  if (value === null || value === '') return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    const parsed: unknown = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  }
  if (trimmed.startsWith('{')) {
    const inner = trimmed.slice(1, -1);
    return inner === '' ? [] : inner.split(',').map((s) => s.replace(/^"|"$/g, ''));
  }
  return [];
}

export const toExercise = (r: ExerciseRow): Exercise => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  trackingType: r.tracking_type as TrackingType,
  primaryMuscle: r.primary_muscle,
  secondaryMuscles: parseList(r.secondary_muscles),
  equipment: r.equipment,
  archivedAt: toCanonicalIsoOrNull(r.archived_at),
  imageUrl: r.image_url ?? null,
});

export const toRoutineSet = (r: RoutineSetRow): RoutineSet => ({
  id: r.id,
  position: r.position,
  setType: r.set_type as SetType,
  targetWeightKg: r.target_weight_kg,
  targetReps: r.target_reps,
  targetRepsMax: r.target_reps_max,
  targetDurationS: r.target_duration_s,
  targetDistanceM: r.target_distance_m,
});

export const toWorkout = (r: WorkoutRow): Workout => ({
  id: r.id,
  routineId: r.routine_id,
  name: r.name ?? '',
  notes: r.notes ?? '',
  startedAt: toCanonicalIso(r.started_at),
  finishedAt: toCanonicalIsoOrNull(r.finished_at),
});

export const toWorkoutSet = (r: WorkoutSetRow): WorkoutSet => ({
  id: r.id,
  workoutExerciseId: r.workout_exercise_id,
  position: r.position,
  setType: r.set_type as SetType,
  weightKg: r.weight_kg,
  reps: r.reps,
  durationS: r.duration_s,
  distanceM: r.distance_m,
  rpe: r.rpe,
  completedAt: toCanonicalIsoOrNull(r.completed_at),
});

export const toWorkoutExercise = (r: WorkoutExerciseRow, sets: WorkoutSet[]): WorkoutExercise => ({
  id: r.id,
  workoutId: r.workout_id,
  exerciseId: r.exercise_id,
  position: r.position,
  supersetGroup: r.superset_group,
  restSeconds: r.rest_seconds,
  notes: r.notes ?? '',
  sets,
});

/** Placeholders `?, ?, ?` para listas em `IN (...)`. */
export const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');
