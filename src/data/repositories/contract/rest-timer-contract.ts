import type { Repos, ReposFactory } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeRestTimerContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — timer de descanso`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('começa vazio', async () => {
      expect(await repos.restTimer.get()).toBeNull();
    });

    it('guarda na forma canônica e substitui o anterior', async () => {
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30Z' });
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await repos.restTimer.set({ workoutId: 'w2', restEndsAt: '2026-11-28T10:05:00.000Z' });
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w2', restEndsAt: '2026-11-28T10:05:00.000Z' });
    });

    it('rejeita horário inválido sem alterar o atual', async () => {
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await expect(repos.restTimer.set({ workoutId: 'w2', restEndsAt: 'depois' })).rejects.toThrow();
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
    });

    it('limpa de forma idempotente', async () => {
      await repos.restTimer.clear();
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await repos.restTimer.clear();
      await repos.restTimer.clear();
      expect(await repos.restTimer.get()).toBeNull();
    });

    it('notifica assinantes', async () => {
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await eventually(() => calls > 0);
      const afterSet = calls;
      await repos.restTimer.clear();
      await eventually(() => calls > afterSet);
      off();
    });
  });
}
