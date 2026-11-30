import { placeholderFor, previousValues, resolveForCompletion, targetValues } from '@/domain/prefill';
import type { RoutineSet, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('previousValues', () => {
  it('indexa pela posição entre todas as séries, com null nas não concluídas', () => {
    const values = previousValues([
      set({ position: 2, weightKg: 85, reps: 6 }),
      set({ position: 0, weightKg: 80, reps: 8 }),
      set({ position: 1, weightKg: 999, reps: 1, completedAt: null }),
    ]);
    expect(values).toEqual([
      { weightKg: 80, reps: 8, durationS: null, distanceM: null },
      null,
      { weightKg: 85, reps: 6, durationS: null, distanceM: null },
    ]);
  });
});

describe('placeholderFor', () => {
  const previous = [{ weightKg: 80, reps: 8, durationS: null, distanceM: null }];
  const target = { weightKg: 70, reps: 10, durationS: null, distanceM: null };

  it('prioriza o anterior, depois o alvo, depois null', () => {
    expect(placeholderFor(0, previous, target)).toEqual(previous[0]);
    expect(placeholderFor(1, previous, target)).toEqual(target);
    expect(placeholderFor(1, previous, null)).toBeNull();
  });

  it('anterior null (série não concluída) cai para o alvo', () => {
    expect(placeholderFor(0, [null, previous[0]], target)).toEqual(target);
    expect(placeholderFor(0, [null], null)).toBeNull();
  });
});

describe('targetValues', () => {
  it('extrai os alvos de uma série de rotina', () => {
    const rs: RoutineSet = { id: 'r', position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 12, targetRepsMax: null, targetDurationS: null, targetDistanceM: null };
    expect(targetValues(rs)).toEqual({ weightKg: 60, reps: 12, durationS: null, distanceM: null, repsMax: null });
  });
});

describe('resolveForCompletion', () => {
  it('completa só campos vazios', () => {
    const input = { weightKg: 82.5, reps: null, durationS: null, distanceM: null };
    const placeholder = { weightKg: 80, reps: 8, durationS: null, distanceM: null };
    expect(resolveForCompletion(input, placeholder)).toEqual({ weightKg: 82.5, reps: 8, durationS: null, distanceM: null });
  });

  it('sem placeholder mantém a entrada', () => {
    const input = { weightKg: null, reps: 5, durationS: null, distanceM: null };
    expect(resolveForCompletion(input, null)).toEqual(input);
  });
});
