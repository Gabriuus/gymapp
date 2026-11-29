import type { Repos } from '@/data/repositories/types';
import { computeRecords, recordKindsFor } from '@/domain/records';
import type { CompletedSetRecord, Exercise, UnitSystem, WorkoutSet } from '@/domain/types';
import { formatRecordValue, recordLabel, type RecordLine } from '@/features/workout/summary';

export interface ExerciseSession {
  workoutId: string;
  finishedAt: string;
  sets: WorkoutSet[];
}

export interface ExerciseDetail {
  exercise: Exercise;
  unit: UnitSystem;
  completed: CompletedSetRecord[];
  records: RecordLine[];
  sessions: ExerciseSession[];
}

export const MAX_SESSIONS = 10;

export async function loadExerciseDetail(repos: Repos, exerciseId: string): Promise<ExerciseDetail | null> {
  const exercise = await repos.exercises.get(exerciseId);
  if (!exercise) return null;
  const [profile, completed] = await Promise.all([repos.profile.get(), repos.stats.completedSets(exerciseId)]);
  const values = computeRecords(exercise.trackingType, completed.map((r) => r.set));
  const records = recordKindsFor(exercise.trackingType)
    .filter((kind) => values[kind] !== undefined)
    .map((kind) => ({ kind, label: recordLabel(kind, exercise.trackingType), value: formatRecordValue(kind, values[kind] as number, profile.unitSystem) }));

  const byWorkout = new Map<string, ExerciseSession>();
  for (const r of completed) {
    const s = byWorkout.get(r.workoutId) ?? { workoutId: r.workoutId, finishedAt: r.finishedAt, sets: [] };
    s.sets.push(r.set);
    byWorkout.set(r.workoutId, s);
  }
  const sessions = [...byWorkout.values()].reverse().slice(0, MAX_SESSIONS);
  return { exercise, unit: profile.unitSystem, completed, records, sessions };
}
