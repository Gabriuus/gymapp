import { countsForStats, estimateOneRepMax, paceSecondsPerKm } from './metrics';
import type { TrackingType, WorkoutSet } from './types';

export type RecordKind =
  | 'max_weight'
  | 'max_e1rm'
  | 'max_set_volume'
  | 'max_reps'
  | 'max_duration'
  | 'max_distance'
  | 'best_pace';

export type Records = Partial<Record<RecordKind, number>>;

const KINDS: Record<TrackingType, RecordKind[]> = {
  weight_reps: ['max_weight', 'max_e1rm', 'max_set_volume'],
  bodyweight_reps: ['max_reps', 'max_weight'],
  duration: ['max_duration'],
  distance_duration: ['max_distance', 'best_pace'],
};

const LOWER_IS_BETTER: ReadonlySet<RecordKind> = new Set(['best_pace']);

export function recordKindsFor(t: TrackingType): RecordKind[] {
  return KINDS[t];
}

const positive = (v: number | null): number | null => (v !== null && v > 0 ? v : null);

function valueOf(t: TrackingType, kind: RecordKind, s: WorkoutSet): number | null {
  switch (kind) {
    case 'max_weight': {
      // Série com 0 reps não conta.
      if (s.reps !== null && s.reps <= 0) return null;
      if (t === 'bodyweight_reps') return s.weightKg ?? 0; // sem carga extra = 0
      if (t === 'weight_reps' && s.reps === null) return null;
      return s.weightKg;
    }
    case 'max_e1rm':
      return s.weightKg !== null && s.reps !== null ? estimateOneRepMax(s.weightKg, s.reps) : null;
    case 'max_set_volume': {
      if (s.weightKg === null || s.reps === null) return null;
      const volume = s.weightKg * s.reps;
      return volume === 0 ? null : volume;
    }
    case 'max_reps':
      return positive(s.reps);
    case 'max_duration':
      return positive(s.durationS);
    case 'max_distance':
      return positive(s.distanceM);
    case 'best_pace':
      return s.distanceM !== null && s.durationS !== null ? paceSecondsPerKm(s.distanceM, s.durationS) : null;
  }
}

function isBetter(kind: RecordKind, candidate: number, current: number): boolean {
  return LOWER_IS_BETTER.has(kind) ? candidate < current : candidate > current;
}

export function computeRecords(t: TrackingType, sets: WorkoutSet[]): Records {
  const records: Records = {};
  for (const s of sets) {
    if (!countsForStats(s)) continue;
    for (const kind of KINDS[t]) {
      const value = valueOf(t, kind, s);
      if (value === null) continue;
      const current = records[kind];
      if (current === undefined || isBetter(kind, value, current)) records[kind] = value;
    }
  }
  return records;
}

/** Recordes batidos em `current` em relação a `previous`. Exige valor anterior. */
export function newRecords(t: TrackingType, previous: WorkoutSet[], current: WorkoutSet[]): RecordKind[] {
  const before = computeRecords(t, previous);
  const now = computeRecords(t, current);
  return KINDS[t].filter((kind) => {
    const b = before[kind];
    const n = now[kind];
    return b !== undefined && n !== undefined && isBetter(kind, n, b);
  });
}
