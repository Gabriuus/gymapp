import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { loadHistoryDetail, saveWorkoutAsRoutine } from '@/features/history/history-detail';
import { testRepos } from '@/testing/render';

describe('history-detail', () => {
  it('carrega treino finalizado e recusa em andamento', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const open = await repos.workouts.start({ name: 'Aberto', routineId: null, exercises: [] });
    const detail = await loadHistoryDetail(repos, id);
    expect(detail?.workout.id).toBe(id);
    expect(detail?.exercises.get(BENCH_ID)?.name).toBe('Supino reto (barra)');
    expect(detail?.summary.completedSets).toBe(1);
    expect(await loadHistoryDetail(repos, open.id)).toBeNull();
    expect(await loadHistoryDetail(repos, 'nao-existe')).toBeNull();
  });

  it('salva como rotina com alvos e posição no fim', async () => {
    const repos = testRepos();
    await repos.routines.save({ id: 'r0', name: 'Antiga', notes: '', position: 4, exercises: [] });
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const workout = await repos.workouts.get(id);
    let n = 0;
    const routineId = await saveWorkoutAsRoutine(repos, workout!, () => `id-${++n}`);
    const routine = await repos.routines.get(routineId);
    expect(routine?.position).toBe(5);
    expect(routine?.exercises[0].sets[0]).toMatchObject({ targetWeightKg: 80, targetReps: 8 });
  });
});
