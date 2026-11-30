import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';

export function describeExerciseNotesContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — nota fixa do exercício`, () => {
    let repos: Repos;
    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('sem nota devolve vazio; grava, troca e apaga', async () => {
      expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('');
      await repos.exerciseNotes.set(BENCH_ID, '  banco no furo 3  ');
      expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('banco no furo 3');
      await repos.exerciseNotes.set(BENCH_ID, 'pegada fechada');
      expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('pegada fechada');
      await repos.exerciseNotes.set(BENCH_ID, '   ');
      expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('');
      expect(await repos.exerciseNotes.all()).toEqual({});
    });

    it('all devolve todas as notas por exercício', async () => {
      await repos.exerciseNotes.set(BENCH_ID, 'a');
      await repos.exerciseNotes.set(PULLUP_ID, 'b');
      expect(await repos.exerciseNotes.all()).toEqual({ [BENCH_ID]: 'a', [PULLUP_ID]: 'b' });
    });

    it('avisa os assinantes ao gravar', async () => {
      const listener = jest.fn();
      const off = repos.subscribe(listener);
      await repos.exerciseNotes.set(BENCH_ID, 'a');
      await new Promise((r) => setTimeout(r, 0));
      expect(listener).toHaveBeenCalled();
      off();
    });
  });
}
