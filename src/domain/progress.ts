import { countsForStats, estimateOneRepMax, paceSecondsPerKm, setVolume } from './metrics';
import type { CompletedSetRecord, TrackingType, WorkoutSet } from './types';

export type ProgressMetric = 'e1rm' | 'max_weight' | 'volume' | 'max_reps' | 'max_duration' | 'max_distance' | 'best_pace';

const METRICS: Record<TrackingType, ProgressMetric[]> = {
  weight_reps: ['e1rm', 'max_weight', 'volume'],
  bodyweight_reps: ['max_reps', 'max_weight'],
  duration: ['max_duration'],
  distance_duration: ['max_distance', 'best_pace'],
};

export const PROGRESS_LABELS: Record<ProgressMetric, string> = {
  e1rm: '1RM estimado',
  max_weight: 'Maior carga',
  volume: 'Volume',
  max_reps: 'Repetições',
  max_duration: 'Duração',
  max_distance: 'Distância',
  best_pace: 'Ritmo',
};

export interface ProgressPoint {
  workoutId: string;
  finishedAt: string;
  value: number;
}

export function progressMetricsFor(t: TrackingType): ProgressMetric[] {
  return METRICS[t];
}

const positive = (n: number | null): number | null => (n !== null && n > 0 ? n : null);

function setValue(t: TrackingType, metric: ProgressMetric, s: WorkoutSet): number | null {
  switch (metric) {
    case 'e1rm':
      return s.weightKg !== null && s.reps !== null ? estimateOneRepMax(s.weightKg, s.reps) : null;
    case 'max_weight':
      if (s.reps !== null && s.reps <= 0) return null;
      return t === 'bodyweight_reps' ? (s.weightKg ?? 0) : s.weightKg;
    case 'max_reps':
      return positive(s.reps);
    case 'max_duration':
      return positive(s.durationS);
    case 'max_distance':
      return positive(s.distanceM);
    case 'best_pace':
      return s.distanceM !== null && s.durationS !== null ? paceSecondsPerKm(s.distanceM, s.durationS) : null;
    case 'volume':
      return null;
  }
}

/** Um ponto por treino (na ordem recebida — `stats.completedSets` já vem por `finishedAt ASC`). */
export function progressSeries(t: TrackingType, metric: ProgressMetric, records: CompletedSetRecord[]): ProgressPoint[] {
  const groups = new Map<string, { finishedAt: string; sets: WorkoutSet[] }>();
  for (const r of records) {
    if (!countsForStats(r.set)) continue;
    const g = groups.get(r.workoutId) ?? { finishedAt: r.finishedAt, sets: [] };
    g.sets.push(r.set);
    groups.set(r.workoutId, g);
  }
  const points: ProgressPoint[] = [];
  for (const [workoutId, g] of groups) {
    let value: number | null = null;
    if (metric === 'volume') {
      const total = g.sets.reduce((sum, s) => sum + setVolume(t, s), 0);
      value = total > 0 ? total : null;
    } else {
      for (const s of g.sets) {
        const v = setValue(t, metric, s);
        if (v === null) continue;
        if (value === null || (metric === 'best_pace' ? v < value : v > value)) value = v;
      }
    }
    if (value !== null) points.push({ workoutId, finishedAt: g.finishedAt, value });
  }
  return points;
}
