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

  it('série com 0 reps não conta para max_weight, 1RM nem volume', () => {
    expect(computeRecords('weight_reps', [set({ weightKg: 200, reps: 0 })])).toEqual({});
    expect(computeRecords('weight_reps', [set({ weightKg: 100, reps: 0 }), set({ weightKg: 60, reps: 5 })]).max_weight).toBe(60);
  });

  it('max_set_volume ignora volume 0', () => {
    expect(computeRecords('weight_reps', [set({ weightKg: 0, reps: 10 })]).max_set_volume).toBeUndefined();
  });

  it('bodyweight_reps: peso nulo vale 0 e compete com assistência negativa', () => {
    const records = computeRecords('bodyweight_reps', [set({ reps: 10 }), set({ reps: 12, weightKg: -20 })]);
    expect(records).toEqual({ max_reps: 12, max_weight: 0 });
  });

  it('bodyweight_reps: série com 0 reps não conta para max_weight', () => {
    expect(computeRecords('bodyweight_reps', [set({ reps: 0, weightKg: 30 })]).max_weight).toBeUndefined();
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

  it('bodyweight_reps: carga extra supera peso corporal puro', () => {
    expect(newRecords('bodyweight_reps', [set({ reps: 10 })], [set({ reps: 8, weightKg: 10 })])).toContain('max_weight');
  });

  it('empate não é recorde (maior é melhor)', () => {
    expect(newRecords('weight_reps', [set({ weightKg: 80, reps: 8 })], [set({ weightKg: 80, reps: 8 })])).toEqual([]);
  });

  it('empate não é recorde (menor é melhor)', () => {
    const s = [set({ distanceM: 5000, durationS: 1500 })];
    expect(newRecords('distance_duration', s, s)).toEqual([]);
  });

  it('ritmo menor é recorde', () => {
    const previous = [set({ distanceM: 5000, durationS: 1500 })];
    const current = [set({ distanceM: 5000, durationS: 1450 })];
    expect(newRecords('distance_duration', previous, current)).toEqual(['best_pace']);
  });
});

describe('recordes ignoram valores não positivos', () => {
  it('max_reps, max_duration e max_distance retornam nada para 0', () => {
    expect(computeRecords('bodyweight_reps', [set({ reps: 0 })])).not.toHaveProperty('max_reps');
    expect(computeRecords('duration', [set({ durationS: 0 })])).toEqual({});
    expect(computeRecords('distance_duration', [set({ distanceM: 0, durationS: 0 })])).not.toHaveProperty('max_distance');
  });

  it('newRecords não marca recorde quando o melhor anterior era 0', () => {
    expect(newRecords('duration', [set({ durationS: 0 })], [set({ durationS: 30 })])).toEqual([]);
    expect(newRecords('bodyweight_reps', [set({ reps: 0 })], [set({ reps: 5 })])).not.toContain('max_reps');
    expect(newRecords('distance_duration', [set({ distanceM: 0, durationS: 60 })], [set({ distanceM: 100, durationS: 60 })])).not.toContain('max_distance');
  });
});

