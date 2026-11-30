import { toCanonicalIso, toCanonicalIsoOrNull } from '@/data/sql/timestamps';
import { byPosition, type Exercise, type RoutineDetail, type SetType, type TrackingType, type WorkoutDetail } from '@/domain/types';

/** Linha crua do PostgREST (`select *`). */
export type PgRow = Record<string, unknown>;

export interface StudentRows {
  exercises: PgRow[];
  routines: PgRow[];
  routineExercises: PgRow[];
  routineSets: PgRow[];
  workouts: PgRow[];
  workoutExercises: PgRow[];
  workoutSets: PgRow[];
}

/** Cópia em memória dos dados de um aluno, lida online pelo treinador (spec §13). */
export interface StudentData {
  /** Catálogo global + personalizados do aluno. */
  exercises: Exercise[];
  routines: RoutineDetail[];
  /** routineId → coachId das rotinas vinculadas. */
  routineCoaches: Record<string, string>;
  /** Só os finalizados. */
  workouts: WorkoutDetail[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const int = (v: unknown): number => num(v) ?? 0;
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const ts = (v: unknown): string | null => toCanonicalIsoOrNull(strOrNull(v));

function groupBy(rows: PgRow[], key: string): Map<string, PgRow[]> {
  const map = new Map<string, PgRow[]>();
  for (const r of rows) {
    const k = str(r[key]);
    const bucket = map.get(k);
    if (bucket) bucket.push(r);
    else map.set(k, [r]);
  }
  return map;
}

export function buildStudentData(rows: StudentRows): StudentData {
  const exercises: Exercise[] = rows.exercises.map((r) => ({
    id: str(r.id),
    userId: strOrNull(r.user_id),
    name: str(r.name),
    trackingType: str(r.tracking_type) as TrackingType,
    primaryMuscle: str(r.primary_muscle),
    secondaryMuscles: list(r.secondary_muscles),
    equipment: str(r.equipment),
    archivedAt: ts(r.archived_at),
    imageUrl: typeof r.image_url === 'string' && r.image_url ? r.image_url : null,
  }));

  const routineSets = groupBy(rows.routineSets, 'routine_exercise_id');
  const routineExercises = groupBy(rows.routineExercises, 'routine_id');
  const routineCoaches: Record<string, string> = {};
  const routines: RoutineDetail[] = rows.routines
    .map((r) => {
      const id = str(r.id);
      const coach = strOrNull(r.coach_id);
      if (coach) routineCoaches[id] = coach;
      return {
        id,
        name: str(r.name),
        notes: str(r.notes),
        position: int(r.position),
        exercises: (routineExercises.get(id) ?? [])
          .map((re) => ({
            id: str(re.id),
            exerciseId: str(re.exercise_id),
            position: int(re.position),
            supersetGroup: num(re.superset_group),
            restSeconds: num(re.rest_seconds),
            notes: str(re.notes),
            sets: (routineSets.get(str(re.id)) ?? [])
              .map((s) => ({
                id: str(s.id),
                position: int(s.position),
                setType: (str(s.set_type) || 'normal') as SetType,
                targetWeightKg: num(s.target_weight_kg),
                targetReps: num(s.target_reps),
                targetRepsMax: num(s.target_reps_max),
                targetDurationS: num(s.target_duration_s),
                targetDistanceM: num(s.target_distance_m),
              }))
              .sort(byPosition),
          }))
          .sort(byPosition),
      };
    })
    .sort(byPosition);

  const workoutSets = groupBy(rows.workoutSets, 'workout_exercise_id');
  const workoutExercises = groupBy(rows.workoutExercises, 'workout_id');
  const workouts: WorkoutDetail[] = rows.workouts
    .filter((w) => w.finished_at !== null && w.finished_at !== undefined)
    .map((w) => {
      const id = str(w.id);
      return {
        id,
        routineId: strOrNull(w.routine_id),
        name: str(w.name),
        notes: str(w.notes),
        startedAt: toCanonicalIso(str(w.started_at)),
        finishedAt: ts(w.finished_at),
        exercises: (workoutExercises.get(id) ?? [])
          .map((we) => ({
            id: str(we.id),
            workoutId: id,
            exerciseId: str(we.exercise_id),
            position: int(we.position),
            supersetGroup: num(we.superset_group),
            restSeconds: num(we.rest_seconds),
            notes: str(we.notes),
            sets: (workoutSets.get(str(we.id)) ?? [])
              .map((s) => ({
                id: str(s.id),
                workoutExerciseId: str(we.id),
                position: int(s.position),
                setType: (str(s.set_type) || 'normal') as SetType,
                weightKg: num(s.weight_kg),
                reps: num(s.reps),
                durationS: num(s.duration_s),
                distanceM: num(s.distance_m),
                rpe: num(s.rpe),
                completedAt: ts(s.completed_at),
              }))
              .sort(byPosition),
          }))
          .sort(byPosition),
      };
    });

  return { exercises, routines, routineCoaches, workouts };
}
