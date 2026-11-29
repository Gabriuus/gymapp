import { createMemoryRepos } from '@/data/memory';
import { COACH_ID, coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { loadStudentHome } from '@/features/trainer/student-home';

describe('loadStudentHome', () => {
  it('resume rotinas, treinos e exercícios treinados', async () => {
    const repos = createMemoryRepos({
      userId: 'stu',
      seedExercises: GLOBAL_EXERCISES,
      seedRoutines: [coachedRoutine('r1', 'Push'), { ...coachedRoutine('r2', 'Legs'), position: 1 }],
      routineCoaches: { r1: COACH_ID },
    });
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 60, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, [{ weightKg: 62, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-29T10:00:00.000Z', GLOBAL_EXERCISES[2].id, [{ weightKg: 0, reps: 10, done: false }]);

    const home = await loadStudentHome(repos, COACH_ID);
    expect(home.routines).toEqual([
      { id: 'r1', name: 'Push', mine: true, exerciseNames: ['Supino reto (barra)'] },
      { id: 'r2', name: 'Legs', mine: false, exerciseNames: ['Supino reto (barra)'] },
    ]);
    expect(home.workoutCount).toBe(3);
    expect(home.lastWorkoutAt).toBe('2026-11-29T10:00:00.000Z');
    expect(home.trained).toEqual([{ id: BENCH_ID, name: 'Supino reto (barra)', sessions: 2, lastAt: '2026-11-28T10:00:00.000Z' }]);
  });
});
