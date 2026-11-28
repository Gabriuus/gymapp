import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';
import { byIdAsc, byIdDesc, finishedWorkout, finishedWorkoutWith } from './helpers';

export function describeStatsContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — estatísticas`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    describe('completedSets', () => {
      it('considera só treinos finalizados e séries concluídas', async () => {
        const w1 = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [
          { weightKg: 80, reps: 8, done: true },
          { weightKg: 80, reps: 8, done: false },
        ]);
        const w2 = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 5, done: true }]);
        await repos.workouts.start({ name: 'aberto', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ weightKg: 999, reps: 1 }] }] });

        const records = await repos.stats.completedSets(BENCH_ID);
        expect(records.map((r) => [r.workoutId, r.set.weightKg])).toEqual([[w1, 80], [w2, 85]]);
        expect(records[0].finishedAt).toBe('2026-11-26T10:00:00.000Z');

        const excluding = await repos.stats.completedSets(BENCH_ID, { excludeWorkoutId: w2 });
        expect(excluding.map((r) => r.workoutId)).toEqual([w1]);
      });

      it('ordena por finishedAt, workoutId, posição do exercício e posição da série', async () => {
        const at = '2026-11-27T10:00:00.000Z';
        const make = (base: number) =>
          finishedWorkoutWith(repos, at, [
            { exerciseId: BENCH_ID, sets: [{ weightKg: base + 1, reps: 5, done: true }, { weightKg: base + 2, reps: 5, done: true }] },
            { exerciseId: PULLUP_ID, sets: [{ weightKg: 0, reps: 5, done: true }] },
            { exerciseId: BENCH_ID, sets: [{ weightKg: base + 3, reps: 5, done: true }] },
          ]);
        const x = await make(100);
        const y = await make(200);
        const [first, second] = [x, y].sort(byIdAsc);
        const base = (id: string) => (id === x ? 100 : 200);

        const records = await repos.stats.completedSets(BENCH_ID);
        expect(records.map((r) => [r.workoutId, r.set.weightKg])).toEqual([
          [first, base(first) + 1],
          [first, base(first) + 2],
          [first, base(first) + 3],
          [second, base(second) + 1],
          [second, base(second) + 2],
          [second, base(second) + 3],
        ]);
      });

      it('remover um exercício de um treino finalizado tira suas séries das estatísticas', async () => {
        const w = await finishedWorkoutWith(repos, '2026-11-27T10:00:00.000Z', [
          { exerciseId: BENCH_ID, sets: [{ weightKg: 80, reps: 5, done: true }] },
          { exerciseId: BENCH_ID, sets: [{ weightKg: 90, reps: 5, done: true }] },
        ]);
        const detail = await repos.workouts.get(w);
        await repos.workouts.removeExercise(detail!.exercises[0].id);
        expect((await repos.stats.completedSets(BENCH_ID)).map((r) => r.set.weightKg)).toEqual([90]);
      });
    });

    describe('lastWorkoutSets', () => {
      it('retorna todas as séries do exercício no treino finalizado mais recente', async () => {
        await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
        const latest = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
          { weightKg: 40, reps: 10, done: true, setType: 'warmup' },
          { weightKg: 82.5, reps: 8, done: true },
          { weightKg: 82.5, reps: 8, done: false },
        ]);
        await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', PULLUP_ID, [{ weightKg: 0, reps: 10, done: true }]);

        const sets = await repos.stats.lastWorkoutSets(BENCH_ID);
        expect(sets.map((s) => [s.position, s.setType, s.weightKg, s.completedAt !== null])).toEqual([
          [0, 'warmup', 40, true],
          [1, 'normal', 82.5, true],
          [2, 'normal', 82.5, false],
        ]);
        expect((await repos.stats.lastWorkoutSets(BENCH_ID, { excludeWorkoutId: latest })).map((s) => s.weightKg)).toEqual([80]);
        expect(await repos.stats.lastWorkoutSets('sem-historico')).toEqual([]);
      });

      it('ignora treinos em que o exercício não tem série concluída', async () => {
        await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
        await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 999, reps: 8, done: false }]);
        expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => s.weightKg)).toEqual([80]);
      });

      it('usa só a primeira ocorrência do exercício no treino', async () => {
        await finishedWorkoutWith(repos, '2026-11-27T10:00:00.000Z', [
          { exerciseId: BENCH_ID, sets: [{ weightKg: 100, reps: 5, done: true }, { weightKg: 101, reps: 5, done: false }] },
          { exerciseId: PULLUP_ID, sets: [{ weightKg: 0, reps: 5, done: true }] },
          { exerciseId: BENCH_ID, sets: [{ weightKg: 200, reps: 5, done: true }] },
        ]);
        expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => s.weightKg)).toEqual([100, 101]);
      });

      it('desempata finishedAt igual por id decrescente', async () => {
        const at = '2026-11-27T10:00:00.000Z';
        const x = await finishedWorkout(repos, at, BENCH_ID, [{ weightKg: 70, reps: 5, done: true }]);
        const y = await finishedWorkout(repos, at, BENCH_ID, [{ weightKg: 75, reps: 5, done: true }]);
        const winner = [x, y].sort(byIdDesc)[0];
        expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => s.weightKg)).toEqual([winner === x ? 70 : 75]);
      });
    });
  });
}
