import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { loadExerciseDetail } from '@/features/exercises/exercise-detail';
import { testRepos } from '@/testing/render';

describe('loadExerciseDetail', () => {
  it('recordes, sessões e registros', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
      { weightKg: 40, reps: 10, done: true, setType: 'warmup' },
      { weightKg: 85, reps: 5, done: true },
    ]);
    const d = await loadExerciseDetail(repos, BENCH_ID);
    expect(d?.exercise.name).toBe('Supino reto (barra)');
    expect(d?.records.map((r) => r.label)).toEqual(['Maior carga', 'Maior 1RM estimado', 'Maior volume numa série']);
    expect(d?.records[0].value).toBe('85 kg');
    expect(d?.sessions.map((s) => s.finishedAt)).toEqual(['2026-11-27T10:00:00.000Z', '2026-11-20T10:00:00.000Z']);
    expect(d?.sessions[0].sets).toHaveLength(2);
    expect(d?.completed).toHaveLength(3);
  });

  it('desconhecido devolve null', async () => {
    expect(await loadExerciseDetail(testRepos(), 'nao-existe')).toBeNull();
  });
});
