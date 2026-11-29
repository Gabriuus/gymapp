import { PROGRESS_LABELS, progressMetricsFor, progressSeries } from '@/domain/progress';
import type { CompletedSetRecord, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-01T10:00:00.000Z',
  ...over,
});
const rec = (workoutId: string, finishedAt: string, s: Partial<WorkoutSet>): CompletedSetRecord => ({ workoutId, finishedAt, set: set(s) });

describe('progressMetricsFor', () => {
  it('lista as métricas por tipo', () => {
    expect(progressMetricsFor('weight_reps')).toEqual(['e1rm', 'max_weight', 'volume']);
    expect(progressMetricsFor('bodyweight_reps')).toEqual(['max_reps', 'max_weight']);
    expect(progressMetricsFor('duration')).toEqual(['max_duration']);
    expect(progressMetricsFor('distance_duration')).toEqual(['max_distance', 'best_pace']);
    expect(PROGRESS_LABELS.e1rm).toBe('1RM estimado');
  });
});

describe('progressSeries', () => {
  const records = [
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 40, reps: 10, setType: 'warmup' }),
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 80, reps: 8 }),
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 85, reps: 3 }),
    rec('w2', '2026-11-08T10:00:00.000Z', { weightKg: 82.5, reps: 8 }),
    rec('w3', '2026-11-15T10:00:00.000Z', { weightKg: 90, reps: 0 }),
  ];

  it('maior carga por treino, ignorando aquecimento e 0 reps', () => {
    expect(progressSeries('weight_reps', 'max_weight', records)).toEqual([
      { workoutId: 'w1', finishedAt: '2026-11-01T10:00:00.000Z', value: 85 },
      { workoutId: 'w2', finishedAt: '2026-11-08T10:00:00.000Z', value: 82.5 },
    ]);
  });

  it('1RM estimado (Epley) e volume somado', () => {
    const e1rm = progressSeries('weight_reps', 'e1rm', records);
    expect(e1rm.map((p) => p.workoutId)).toEqual(['w1', 'w2']);
    expect(e1rm[0].value).toBeCloseTo(101.33, 2);
    expect(progressSeries('weight_reps', 'volume', records).map((p) => p.value)).toEqual([80 * 8 + 85 * 3, 82.5 * 8]);
  });

  it('peso corporal: sem carga extra conta como 0', () => {
    const bw = [rec('w1', '2026-11-01T10:00:00.000Z', { reps: 10 }), rec('w2', '2026-11-02T10:00:00.000Z', { reps: 8, weightKg: 10 })];
    expect(progressSeries('bodyweight_reps', 'max_weight', bw).map((p) => p.value)).toEqual([0, 10]);
    expect(progressSeries('bodyweight_reps', 'max_reps', bw).map((p) => p.value)).toEqual([10, 8]);
  });

  it('ritmo: menor é melhor, distância 0 não conta', () => {
    const run = [
      rec('w1', '2026-11-01T10:00:00.000Z', { distanceM: 5000, durationS: 1500 }),
      rec('w1', '2026-11-01T10:00:00.000Z', { distanceM: 1000, durationS: 280 }),
      rec('w2', '2026-11-02T10:00:00.000Z', { distanceM: 0, durationS: 100 }),
    ];
    expect(progressSeries('distance_duration', 'best_pace', run)).toEqual([{ workoutId: 'w1', finishedAt: '2026-11-01T10:00:00.000Z', value: 280 }]);
    expect(progressSeries('distance_duration', 'max_distance', run).map((p) => p.value)).toEqual([5000]);
  });

  it('séries não concluídas não contam', () => {
    expect(progressSeries('duration', 'max_duration', [rec('w1', '2026-11-01T10:00:00.000Z', { durationS: 60, completedAt: null })])).toEqual([]);
  });
});
