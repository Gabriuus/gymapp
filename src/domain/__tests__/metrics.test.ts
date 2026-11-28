import { countCompletedSets, countsForStats, estimateOneRepMax, paceSecondsPerKm, setVolume, workoutVolume } from '@/domain/metrics';
import type { TrackingType, WorkoutDetail, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('estimateOneRepMax', () => {
  it('usa Epley e trata 1 rep como o próprio peso', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(80, 8)).toBeCloseTo(101.33, 2);
  });
  it('retorna null para reps ou peso inválidos', () => {
    expect(estimateOneRepMax(80, 0)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
  });
});

describe('volume e contagens', () => {
  it('setVolume só vale para weight_reps', () => {
    expect(setVolume('weight_reps', set({ weightKg: 80, reps: 8 }))).toBe(640);
    expect(setVolume('bodyweight_reps', set({ weightKg: 10, reps: 8 }))).toBe(0);
  });

  it('countsForStats exclui aquecimento e não concluídas', () => {
    expect(countsForStats(set({}))).toBe(true);
    expect(countsForStats(set({ setType: 'warmup' }))).toBe(false);
    expect(countsForStats(set({ completedAt: null }))).toBe(false);
  });

  const workout: WorkoutDetail = {
    id: 'w', routineId: null, name: 'Push', notes: '', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: null,
    exercises: [
      { id: 'we1', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [
        set({ setType: 'warmup', weightKg: 40, reps: 10 }),
        set({ weightKg: 80, reps: 8 }),
        set({ weightKg: 80, reps: 8, completedAt: null }),
      ] },
      { id: 'we2', workoutId: 'w', exerciseId: 'pullup', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [
        set({ reps: 10 }),
      ] },
    ],
  };
  const types: Record<string, TrackingType> = { bench: 'weight_reps', pullup: 'bodyweight_reps' };

  it('workoutVolume soma séries válidas', () => {
    expect(workoutVolume(workout, (id) => types[id])).toBe(640);
  });

  it('countCompletedSets conta todas as concluídas, inclusive aquecimento', () => {
    expect(countCompletedSets(workout)).toBe(3);
  });
});

describe('paceSecondsPerKm', () => {
  it('calcula segundos por km', () => {
    expect(paceSecondsPerKm(5000, 1500)).toBe(300);
    expect(paceSecondsPerKm(0, 100)).toBeNull();
  });
  it('retorna null para duração ou distância zero/negativa', () => {
    expect(paceSecondsPerKm(5000, 0)).toBeNull();
    expect(paceSecondsPerKm(-1, 100)).toBeNull();
    expect(paceSecondsPerKm(5000, -10)).toBeNull();
  });
});
