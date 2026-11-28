import type { SetType } from '@/domain/types';
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID, USER_ID } from './fixtures';

interface SetSpec {
  weightKg: number;
  reps: number;
  done: boolean;
  setType?: SetType;
}

async function finishedWorkout(repos: Repos, finishedAt: string, exerciseId: string, sets: SetSpec[]): Promise<string> {
  const w = await repos.workouts.start({
    name: 'Treino',
    routineId: null,
    exercises: [{ exerciseId, sets: sets.map((s) => ({ setType: s.setType ?? 'normal', weightKg: s.weightKg, reps: s.reps })) }],
  });
  const ex = w.exercises[0];
  for (let i = 0; i < sets.length; i++) {
    if (sets[i].done) await repos.workouts.updateSet(ex.sets[i].id, { completedAt: finishedAt });
  }
  await repos.workouts.update(w.id, { startedAt: finishedAt, finishedAt });
  return w.id;
}

export function describeWorkoutContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — treinos e estatísticas`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES });
    });

    describe('WorkoutRepo', () => {
      it('start cria treino em andamento com estrutura posicionada', async () => {
        const w = await repos.workouts.start({
          name: 'Push A',
          routineId: null,
          exercises: [
            { exerciseId: BENCH_ID, restSeconds: 120, sets: [{ setType: 'warmup' }, { weightKg: 80, reps: 8 }] },
            { exerciseId: PULLUP_ID, supersetGroup: 1 },
          ],
        });
        expect(w.finishedAt).toBeNull();
        expect(w.exercises.map((e) => [e.exerciseId, e.position, e.supersetGroup, e.restSeconds])).toEqual([
          [BENCH_ID, 0, null, 120],
          [PULLUP_ID, 1, 1, null],
        ]);
        expect(w.exercises[0].sets.map((s) => [s.position, s.setType, s.weightKg, s.reps, s.completedAt])).toEqual([
          [0, 'warmup', null, null, null],
          [1, 'normal', 80, 8, null],
        ]);
        expect(w.exercises[1].sets).toEqual([]);
        expect(await repos.workouts.get(w.id)).toEqual(w);
      });

      it('getActive retorna o não finalizado mais recente', async () => {
        const older = await repos.workouts.start({ name: 'A', routineId: null, exercises: [] });
        const newer = await repos.workouts.start({ name: 'B', routineId: null, exercises: [] });
        await repos.workouts.update(older.id, { startedAt: '2026-11-27T10:00:00.000Z' });
        await repos.workouts.update(newer.id, { startedAt: '2026-11-28T10:00:00.000Z' });
        expect((await repos.workouts.getActive())?.id).toBe(newer.id);
        expect((await repos.workouts.listUnfinished()).map((w) => w.id)).toEqual([newer.id, older.id]);
        await repos.workouts.update(newer.id, { finishedAt: '2026-11-28T11:00:00.000Z' });
        await repos.workouts.update(older.id, { finishedAt: '2026-11-27T11:00:00.000Z' });
        expect(await repos.workouts.getActive()).toBeNull();
      });

      it('adiciona, atualiza e remove exercícios e séries', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{}] }] });
        const added = await repos.workouts.addExercise(w.id, { exerciseId: PULLUP_ID });
        expect(added.position).toBe(1);
        const s = await repos.workouts.addSet(w.exercises[0].id, { weightKg: 60, reps: 10 });
        expect(s.position).toBe(1);
        await repos.workouts.updateSet(s.id, { reps: 12, rpe: 8, completedAt: '2026-11-28T10:00:00.000Z' });
        await repos.workouts.updateExercise(added.id, { notes: 'pegada aberta', supersetGroup: 2 });
        await repos.workouts.removeSet(w.exercises[0].sets[0].id);

        const got = await repos.workouts.get(w.id);
        expect(got?.exercises[0].sets.map((x) => [x.id, x.reps, x.rpe])).toEqual([[s.id, 12, 8]]);
        expect(got?.exercises[1].notes).toBe('pegada aberta');
        expect(got?.exercises[1].supersetGroup).toBe(2);

        await repos.workouts.removeExercise(added.id);
        expect((await repos.workouts.get(w.id))?.exercises).toHaveLength(1);
      });

      it('rejeita ids desconhecidos', async () => {
        await expect(repos.workouts.updateSet('nao-existe', { reps: 1 })).rejects.toThrow();
        await expect(repos.workouts.addSet('nao-existe', {})).rejects.toThrow();
        await expect(repos.workouts.update('nao-existe', { name: 'x' })).rejects.toThrow();
      });

      it('exclui treino', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [] });
        await repos.workouts.delete(w.id);
        expect(await repos.workouts.get(w.id)).toBeNull();
      });

      it('listFinished ordena, limita e pagina', async () => {
        const a = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, []);
        const b = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, []);
        const c = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, []);
        await repos.workouts.start({ name: 'em andamento', routineId: null, exercises: [] });
        expect((await repos.workouts.listFinished({ limit: 10 })).map((w) => w.id)).toEqual([c, b, a]);
        expect((await repos.workouts.listFinished({ limit: 2 })).map((w) => w.id)).toEqual([c, b]);
        expect((await repos.workouts.listFinished({ limit: 10, before: '2026-11-28T10:00:00.000Z' })).map((w) => w.id)).toEqual([b, a]);
      });
    });

    describe('StatsRepo', () => {
      it('completedSets considera só treinos finalizados e séries concluídas', async () => {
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

      it('lastWorkoutSets usa o treino finalizado mais recente com o exercício', async () => {
        await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
        const latest = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
          { weightKg: 40, reps: 10, done: true, setType: 'warmup' },
          { weightKg: 82.5, reps: 8, done: true },
          { weightKg: 82.5, reps: 8, done: false },
        ]);
        await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', PULLUP_ID, [{ weightKg: 0, reps: 10, done: true }]);

        expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => [s.setType, s.weightKg])).toEqual([
          ['warmup', 40],
          ['normal', 82.5],
        ]);
        expect((await repos.stats.lastWorkoutSets(BENCH_ID, { excludeWorkoutId: latest })).map((s) => s.weightKg)).toEqual([80]);
        expect(await repos.stats.lastWorkoutSets('sem-historico')).toEqual([]);
      });
    });
  });
}
