import type { NewExercise, Repos, ReposFactory } from '../types';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from './fixtures';

const NOVO: NewExercise = { name: 'Agachamento hack', trackingType: 'weight_reps', primaryMuscle: 'quadriceps', secondaryMuscles: [], equipment: 'maquina' };

export function describeAdminCatalogContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — catálogo do admin`, () => {
    describe('usuário comum', () => {
      let repos: Repos;
      beforeEach(async () => {
        repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
      });

      it('tem papel user', async () => {
        expect(await repos.profile.role()).toBe('user');
      });

      it('não cria nem edita no catálogo', async () => {
        await expect(repos.exercises.create(NOVO, { catalog: true })).rejects.toThrow();
        await expect(repos.exercises.update(BENCH_ID, { name: 'x' })).rejects.toThrow();
        expect((await repos.exercises.get(BENCH_ID))?.name).toBe('Supino reto (barra)');
      });
    });

    describe('admin', () => {
      let repos: Repos;
      beforeEach(async () => {
        repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, role: 'admin' });
      });

      it('tem papel admin', async () => {
        expect(await repos.profile.role()).toBe('admin');
      });

      it('cria exercício global', async () => {
        const created = await repos.exercises.create(NOVO, { catalog: true });
        expect(created.userId).toBeNull();
        expect(await repos.exercises.get(created.id)).toEqual(created);
      });

      it('edita exercício global, mas não arquiva', async () => {
        await repos.exercises.update(BENCH_ID, { equipment: 'smith' });
        expect((await repos.exercises.get(BENCH_ID))?.equipment).toBe('smith');
        await expect(repos.exercises.archive(BENCH_ID)).rejects.toThrow();
      });

      it('sem catalog continua criando exercício próprio', async () => {
        expect((await repos.exercises.create(NOVO)).userId).toBe(USER_ID);
      });
    });
  });
}
