import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { historyDateLabel, loadHistory, monthLabel } from '@/features/history/history-data';
import { testRepos } from '@/testing/render';

describe('loadHistory', () => {
  it('lista finalizados do mais recente ao mais antigo, com resumo', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const second = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    await repos.workouts.start({ name: 'Em andamento', routineId: null, exercises: [] });

    const page = await loadHistory(repos, 10);
    expect(page.hasMore).toBe(false);
    expect(page.items.map((i) => i.id)[0]).toBe(second);
    expect(page.items).toHaveLength(2);
    expect(page.items[0]).toMatchObject({ completedSets: 1, volumeKg: 680, recordCount: 3, exerciseNames: ['Supino reto (barra)'] });
    expect(page.items[1].recordCount).toBe(0);
  });

  it('respeita o limite e informa que há mais', async () => {
    const repos = testRepos();
    for (const day of ['01', '02', '03']) {
      await finishedWorkout(repos, `2026-11-${day}T10:00:00.000Z`, BENCH_ID, [{ weightKg: 50, reps: 5, done: true }]);
    }
    const page = await loadHistory(repos, 2);
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);
  });
});

describe('rótulos de data', () => {
  it('formata dia e mês em pt-BR', () => {
    expect(historyDateLabel('2026-11-27T13:00:00.000Z')).toMatch(/^sex\.?, 27\/11$/);
    expect(monthLabel('2026-11-27T13:00:00.000Z')).toBe('novembro de 2026');
  });
});
