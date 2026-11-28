import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';
import { byIdDesc, finishedWorkout } from './helpers';

export function describeWorkoutContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — treinos`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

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

    it('getActive e listUnfinished desempatam startedAt igual por id decrescente', async () => {
      const ids: string[] = [];
      for (const n of ['A', 'B', 'C']) {
        const w = await repos.workouts.start({ name: n, routineId: null, exercises: [] });
        await repos.workouts.update(w.id, { startedAt: '2026-11-28T10:00:00.000Z' });
        ids.push(w.id);
      }
      const expected = [...ids].sort(byIdDesc);
      expect((await repos.workouts.listUnfinished()).map((w) => w.id)).toEqual(expected);
      expect((await repos.workouts.getActive())?.id).toBe(expected[0]);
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

    describe('patches', () => {
      it('undefined (ou ausente) mantém o valor', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, notes: 'ex', sets: [{ reps: 5 }] }] });
        await repos.workouts.update(w.id, { notes: 'anotado' });
        await repos.workouts.update(w.id, { notes: undefined, name: 'Renomeado' });
        await repos.workouts.updateExercise(w.exercises[0].id, { notes: undefined, restSeconds: 60 });
        await repos.workouts.updateSet(w.exercises[0].sets[0].id, { reps: undefined, weightKg: 50 });
        const got = await repos.workouts.get(w.id);
        expect([got?.name, got?.notes]).toEqual(['Renomeado', 'anotado']);
        expect([got?.exercises[0].notes, got?.exercises[0].restSeconds]).toEqual(['ex', 60]);
        expect([got?.exercises[0].sets[0].reps, got?.exercises[0].sets[0].weightKg]).toEqual([5, 50]);
      });

      it('null limpa campos anuláveis', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ reps: 5 }] }] });
        const setId = w.exercises[0].sets[0].id;
        await repos.workouts.updateSet(setId, { rpe: 8, completedAt: '2026-11-28T10:00:00.000Z' });
        await repos.workouts.updateSet(setId, { rpe: null, completedAt: null });
        const set = (await repos.workouts.get(w.id))?.exercises[0].sets[0];
        expect([set?.rpe, set?.completedAt]).toEqual([null, null]);
      });
    });

    describe('whitelist de patch', () => {
      it('updateSet ignora chaves desconhecidas (id, workoutExerciseId)', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ reps: 5 }] }] });
        const set = w.exercises[0].sets[0];
        const patch = { id: 'x', workoutExerciseId: 'y', reps: 9 };
        await repos.workouts.updateSet(set.id, patch);
        const got = (await repos.workouts.get(w.id))?.exercises[0].sets[0];
        expect([got?.id, got?.workoutExerciseId, got?.reps]).toEqual([set.id, w.exercises[0].id, 9]);
      });

      it('update ignora chaves desconhecidas (id, exercises)', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{}] }] });
        const patch = { id: 'x', exercises: [], name: 'n' };
        await repos.workouts.update(w.id, patch);
        const got = await repos.workouts.get(w.id);
        expect([got?.id, got?.exercises.length, got?.name]).toEqual([w.id, 1, 'n']);
      });
    });

    describe('ids desconhecidos', () => {
      it('mutações sobre um alvo inexistente rejeitam', async () => {
        await expect(repos.workouts.update('nao-existe', { name: 'x' })).rejects.toThrow();
        await expect(repos.workouts.addExercise('nao-existe', { exerciseId: BENCH_ID })).rejects.toThrow();
        await expect(repos.workouts.updateExercise('nao-existe', { notes: 'x' })).rejects.toThrow();
        await expect(repos.workouts.removeExercise('nao-existe')).rejects.toThrow();
        await expect(repos.workouts.addSet('nao-existe', {})).rejects.toThrow();
        await expect(repos.workouts.updateSet('nao-existe', { reps: 1 })).rejects.toThrow();
        await expect(repos.workouts.removeSet('nao-existe')).rejects.toThrow();
      });

      it('delete é idempotente', async () => {
        await expect(repos.workouts.delete('nao-existe')).resolves.toBeUndefined();
        expect(await repos.workouts.get('nao-existe')).toBeNull();
      });
    });

    describe('cascatas', () => {
      it('removeExercise apaga as séries dele e preserva os outros exercícios', async () => {
        const w = await repos.workouts.start({
          name: 'T',
          routineId: null,
          exercises: [{ exerciseId: BENCH_ID, sets: [{ reps: 5 }] }, { exerciseId: PULLUP_ID, sets: [{ reps: 8 }] }],
        });
        const [bench, pullup] = w.exercises;
        await repos.workouts.removeExercise(bench.id);
        await expect(repos.workouts.updateSet(bench.sets[0].id, { reps: 6 })).rejects.toThrow();
        await expect(repos.workouts.removeSet(bench.sets[0].id)).rejects.toThrow();
        const got = await repos.workouts.get(w.id);
        expect(got?.exercises.map((e) => e.id)).toEqual([pullup.id]);
        expect(got?.exercises[0].sets.map((s) => s.id)).toEqual([pullup.sets[0].id]);
      });

      it('delete apaga exercícios e séries do treino', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ reps: 5 }] }] });
        await repos.workouts.delete(w.id);
        expect(await repos.workouts.get(w.id)).toBeNull();
        await expect(repos.workouts.updateSet(w.exercises[0].sets[0].id, { reps: 6 })).rejects.toThrow();
        await expect(repos.workouts.addSet(w.exercises[0].id, {})).rejects.toThrow();
      });
    });

    describe('listFinished', () => {
      it('ordena, limita e pagina', async () => {
        const a = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, []);
        const b = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, []);
        const c = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, []);
        await repos.workouts.start({ name: 'em andamento', routineId: null, exercises: [] });
        expect((await repos.workouts.listFinished({ limit: 10 })).map((w) => w.id)).toEqual([c, b, a]);
        expect((await repos.workouts.listFinished({ limit: 2 })).map((w) => w.id)).toEqual([c, b]);
        const before = { finishedAt: '2026-11-28T10:00:00.000Z', id: c };
        expect((await repos.workouts.listFinished({ limit: 10, before })).map((w) => w.id)).toEqual([b, a]);
      });

      it('cursor estável: finishedAt igual não perde nem repete treinos', async () => {
        const at = '2026-11-27T10:00:00.000Z';
        const newest = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, []);
        const tied = [await finishedWorkout(repos, at, BENCH_ID, []), await finishedWorkout(repos, at, BENCH_ID, [])].sort(byIdDesc);
        const oldest = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, []);

        const seen: string[] = [];
        let before: { finishedAt: string; id: string } | undefined;
        for (let page = 0; page < 6; page++) {
          const rows = await repos.workouts.listFinished({ limit: 1, before });
          if (rows.length === 0) break;
          expect(rows).toHaveLength(1);
          seen.push(rows[0].id);
          before = { finishedAt: rows[0].finishedAt as string, id: rows[0].id };
        }
        expect(seen).toEqual([newest, ...tied, oldest]);
      });
    });
  });
}
