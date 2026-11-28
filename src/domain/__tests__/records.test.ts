import { computeRecords, newRecords, recordKindsFor } from '@/domain/records';
import type { WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('recordKindsFor', () => {
  it('mapeia tipos de recorde por tracking type', () => {
    expect(recordKindsFor('weight_reps')).toEqual(['max_weight', 'max_e1rm', 'max_set_volume']);
    expect(recordKindsFor('bodyweight_reps')).toEqual(['max_reps', 'max_weight']);
    expect(recordKindsFor('duration')).toEqual(['max_duration']);
    expect(recordKindsFor('distance_duration')).toEqual(['max_distance', 'best_pace']);
  });
});

describe('computeRecords', () => {
  it('weight_reps: maior carga, maior 1RM e maior volume, ignorando aquecimento e não concluídas', () => {
    const records = computeRecords('weight_reps', [
      set({ setType: 'warmup', weightKg: 120, reps: 1 }),
      set({ weightKg: 100, reps: 3, completedAt: null }),
      set({ weightKg: 85, reps: 3 }),
      set({ weightKg: 80, reps: 8 }),
    ]);
    expect(records.max_weight).toBe(85);
    expect(records.max_e1rm).toBeCloseTo(101.33, 2);
    expect(records.max_set_volume).toBe(640);
  });

  it('bodyweight_reps: mais reps e maior carga extra', () => {
    const records = computeRecords('bodyweight_reps', [set({ reps: 12 }), set({ reps: 6, weightKg: 20 })]);
    expect(records).toEqual({ max_reps: 12, max_weight: 20 });
  });

  it('distance_duration: maior distância e menor ritmo', () => {
    const records = computeRecords('distance_duration', [
      set({ distanceM: 5000, durationS: 1500 }),
      set({ distanceM: 3000, durationS: 840 }),
    ]);
    expect(records).toEqual({ max_distance: 5000, best_pace: 280 });
  });

  it('sem séries válidas retorna objeto vazio', () => {
    expect(computeRecords('duration', [set({ durationS: 60, completedAt: null })])).toEqual({});
  });
});

describe('newRecords', () => {
  it('aponta recordes superados', () => {
    const previous = [set({ weightKg: 80, reps: 8 })];
    const current = [set({ weightKg: 82.5, reps: 8 })];
    expect(newRecords('weight_reps', previous, current)).toEqual(['max_weight', 'max_e1rm', 'max_set_volume']);
  });

  it('não aponta recorde na primeira vez que o exercício é feito', () => {
    expect(newRecords('weight_reps', [], [set({ weightKg: 80, reps: 8 })])).toEqual([]);
  });

  it('ritmo menor é recorde', () => {
    const previous = [set({ distanceM: 5000, durationS: 1500 })];
    const current = [set({ distanceM: 5000, durationS: 1450 })];
    expect(newRecords('distance_duration', previous, current)).toEqual(['best_pace']);
  });
});
