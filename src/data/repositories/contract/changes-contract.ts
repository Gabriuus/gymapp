import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually, settle } from './helpers';

export function describeChangesContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — assinatura de mudanças`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('notifica após mutações em qualquer repositório', async () => {
      let calls = 0;
      const unsubscribe = repos.subscribe(() => {
        calls++;
      });

      const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID }] });
      await eventually(() => calls > 0);

      let seen = calls;
      await repos.workouts.addSet(w.exercises[0].id, { reps: 5 });
      await eventually(() => calls > seen);

      seen = calls;
      await repos.routines.save({ id: 'r1', name: 'Push', notes: '', position: 0, exercises: [] });
      await eventually(() => calls > seen);

      unsubscribe();
    });

    it('não notifica após cancelar a assinatura', async () => {
      let calls = 0;
      const unsubscribe = repos.subscribe(() => {
        calls++;
      });
      await repos.routines.save({ id: 'r1', name: 'Push', notes: '', position: 0, exercises: [] });
      await eventually(() => calls > 0);
      await settle();

      unsubscribe();
      const seen = calls;
      await repos.workouts.start({ name: 'T', routineId: null, exercises: [] });
      await repos.routines.save({ id: 'r2', name: 'Pull', notes: '', position: 1, exercises: [] });
      await settle();
      expect(calls).toBe(seen);
    });
  });
}
