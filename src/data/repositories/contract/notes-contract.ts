import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';
import { finishedWorkout } from './helpers';

async function noteOn(repos: Repos, workoutId: string, note: string) {
  const w = await repos.workouts.get(workoutId);
  await repos.workouts.updateExercise(w!.exercises[0].id, { notes: note });
}

export function describeNotesContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — notas por exercício`, () => {
    let repos: Repos;
    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('devolve a nota mais recente não vazia', async () => {
      const a = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
      const b = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
      await noteOn(repos, a, 'banco 3');
      await noteOn(repos, b, '   ');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBe('banco 3');
      await noteOn(repos, b, '  pegada fechada ');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBe('pegada fechada');
      expect(await repos.stats.lastExerciseNote(BENCH_ID, { excludeWorkoutId: b })).toBe('banco 3');
    });

    it('ignora treino em andamento e outros exercícios', async () => {
      const open = await repos.workouts.start({ name: 'Aberto', routineId: null, exercises: [{ exerciseId: BENCH_ID, notes: 'em andamento' }] });
      expect(open.exercises[0].notes).toBe('em andamento');
      const other = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', PULLUP_ID, [{ weightKg: 0, reps: 10, done: true }]);
      await noteOn(repos, other, 'elástico azul');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBeNull();
      expect(await repos.stats.lastExerciseNote(PULLUP_ID)).toBe('elástico azul');
    });
  });
}
