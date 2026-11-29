import type { Repos } from '@/data/repositories/types';
import { countCompletedSets, workoutVolume } from '@/domain/metrics';
import { computeRecords, newRecords, type RecordKind } from '@/domain/records';
import { byPosition, type Exercise, type TrackingType, type UnitSystem } from '@/domain/types';
import { formatDistance, formatDuration, formatNumber, formatWeight } from '@/domain/units';

export interface RecordLine {
  kind: RecordKind;
  label: string;
  value: string;
}

export interface ExerciseSummary {
  exerciseId: string;
  name: string;
  records: RecordLine[];
}

export interface WorkoutSummary {
  workoutId: string;
  name: string;
  notes: string;
  durationS: number;
  volumeKg: number;
  completedSets: number;
  recordCount: number;
  exercises: ExerciseSummary[];
  unit: UnitSystem;
}

export function recordLabel(kind: RecordKind, trackingType: TrackingType): string {
  switch (kind) {
    case 'max_weight':
      return trackingType === 'bodyweight_reps' ? 'Maior carga extra' : 'Maior carga';
    case 'max_e1rm':
      return 'Maior 1RM estimado';
    case 'max_set_volume':
      return 'Maior volume numa série';
    case 'max_reps':
      return 'Mais repetições';
    case 'max_duration':
      return 'Maior duração';
    case 'max_distance':
      return 'Maior distância';
    case 'best_pace':
      return 'Melhor ritmo';
  }
}

const SECONDS_PER_KM_TO_MILE = 1.609344;

export function formatRecordValue(kind: RecordKind, value: number, unit: UnitSystem): string {
  switch (kind) {
    case 'max_weight':
    case 'max_e1rm':
    case 'max_set_volume':
      return formatWeight(value, unit);
    case 'max_reps':
      return `${formatNumber(value, 0)} reps`;
    case 'max_duration':
      return formatDuration(value);
    case 'max_distance':
      return formatDistance(value, unit);
    case 'best_pace':
      return unit === 'metric' ? `${formatDuration(value)} /km` : `${formatDuration(value * SECONDS_PER_KM_TO_MILE)} /mi`;
  }
}

/**
 * Resumo de um treino finalizado (spec §6.3). Recordes não são armazenados (spec §5): compara as
 * séries deste treino com as concluídas em todos os outros treinos finalizados do exercício.
 */
export async function computeSummary(repos: Repos, workoutId: string): Promise<WorkoutSummary | null> {
  const workout = await repos.workouts.get(workoutId);
  if (!workout || workout.finishedAt === null) return null;
  const profile = await repos.profile.get();
  const ordered = [...workout.exercises].sort(byPosition);
  const ids = [...new Set(ordered.map((e) => e.exerciseId))];
  const found = await Promise.all(ids.map((id) => repos.exercises.get(id)));
  const exercises = new Map(found.filter((e): e is Exercise => e !== null).map((e) => [e.id, e]));

  const summaries: ExerciseSummary[] = [];
  for (const id of ids) {
    const exercise = exercises.get(id);
    if (!exercise) continue;
    const current = ordered.filter((e) => e.exerciseId === id).flatMap((e) => e.sets);
    // Só treinos finalizados antes deste: um treino posterior não apaga os recordes daqui.
    // ISO canônico compara como instante.
    const finishedAt = workout.finishedAt;
    const previous = (await repos.stats.completedSets(id, { excludeWorkoutId: workoutId }))
      .filter((r) => r.finishedAt < finishedAt)
      .map((r) => r.set);
    const values = computeRecords(exercise.trackingType, current);
    const records = newRecords(exercise.trackingType, previous, current).map((kind) => ({
      kind,
      label: recordLabel(kind, exercise.trackingType),
      value: formatRecordValue(kind, values[kind] ?? 0, profile.unitSystem),
    }));
    summaries.push({ exerciseId: id, name: exercise.name, records });
  }

  const durationMs = new Date(workout.finishedAt).getTime() - new Date(workout.startedAt).getTime();
  return {
    workoutId,
    name: workout.name,
    notes: workout.notes,
    durationS: Math.max(0, Math.round(durationMs / 1000)),
    volumeKg: workoutVolume(workout, (eid) => exercises.get(eid)?.trackingType),
    completedSets: countCompletedSets(workout),
    recordCount: summaries.reduce((n, s) => n + s.records.length, 0),
    exercises: summaries,
    unit: profile.unitSystem,
  };
}
