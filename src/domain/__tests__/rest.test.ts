import { adjustRestEnd, restAfterCompletion, restEndsAtFrom, restRemainingSeconds } from '@/domain/rest';
import type { WorkoutDetail, WorkoutExercise } from '@/domain/types';

const now = new Date('2026-11-28T10:00:00.000Z');

describe('restRemainingSeconds', () => {
  it('arredonda para cima e nunca é negativo', () => {
    expect(restRemainingSeconds('2026-11-28T10:01:24.500Z', now)).toBe(85);
    expect(restRemainingSeconds('2026-11-28T09:59:00.000Z', now)).toBe(0);
    expect(restRemainingSeconds(null, now)).toBe(0);
  });
});

describe('restEndsAtFrom e adjustRestEnd', () => {
  it('calcula o fim a partir de agora', () => {
    expect(restEndsAtFrom(90, now)).toBe('2026-11-28T10:01:30.000Z');
  });
  it('soma ou subtrai tempo e retorna null se o fim já passou', () => {
    expect(adjustRestEnd('2026-11-28T10:01:00.000Z', 15, now)).toBe('2026-11-28T10:01:15.000Z');
    expect(adjustRestEnd('2026-11-28T10:00:10.000Z', -15, now)).toBeNull();
  });
});

describe('restAfterCompletion', () => {
  const ex = (id: string, position: number, supersetGroup: number | null, restSeconds: number | null): WorkoutExercise => ({
    id, workoutId: 'w', exerciseId: `e-${id}`, position, supersetGroup, restSeconds, notes: '',
    sets: [{ id: `${id}-s0`, workoutExerciseId: id, position: 0, setType: 'normal', weightKg: 50, reps: 10, durationS: null, distanceM: null, rpe: null, completedAt: null }],
  });
  const workout: WorkoutDetail = {
    id: 'w', routineId: null, name: 'T', notes: '', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: null,
    exercises: [ex('a', 0, null, 120), ex('b', 1, null, null), ex('c', 2, 1, 60), ex('d', 3, 1, 75)],
  };

  it('fora de supersérie usa o descanso do exercício ou o padrão', () => {
    expect(restAfterCompletion(workout, 'a-s0', 90)).toBe(120);
    expect(restAfterCompletion(workout, 'b-s0', 90)).toBe(90);
  });

  it('em supersérie só dispara no último exercício do grupo', () => {
    expect(restAfterCompletion(workout, 'c-s0', 90)).toBeNull();
    expect(restAfterCompletion(workout, 'd-s0', 90)).toBe(75);
  });

  it('série desconhecida retorna null', () => {
    expect(restAfterCompletion(workout, 'x', 90)).toBeNull();
  });
});
