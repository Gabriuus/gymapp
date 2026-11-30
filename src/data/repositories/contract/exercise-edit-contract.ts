import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, OTHER_USER_EXERCISE, SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeExerciseEditContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — editar exercício`, () => {
    let repos: Repos;
    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    const create = () =>
      repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });

    it('altera campos e mantém os omitidos', async () => {
      const e = await create();
      await repos.exercises.update(e.id, { name: '  Remada Pendlay (pausa) ', secondaryMuscles: ['biceps', 'lombar'], primaryMuscle: undefined });
      expect(await repos.exercises.get(e.id)).toEqual({ ...e, name: 'Remada Pendlay (pausa)', secondaryMuscles: ['biceps', 'lombar'] });
      await repos.exercises.update(e.id, { trackingType: 'duration', equipment: 'halteres' });
      expect(await repos.exercises.get(e.id)).toMatchObject({ trackingType: 'duration', equipment: 'halteres', primaryMuscle: 'costas' });
    });

    it('grava e remove a imagem', async () => {
      const e = await create();
      await repos.exercises.update(e.id, { imageUrl: 'https://x/y.jpg' });
      expect((await repos.exercises.get(e.id))?.imageUrl).toBe('https://x/y.jpg');
      await repos.exercises.update(e.id, { imageUrl: null });
      expect((await repos.exercises.get(e.id))?.imageUrl).toBeNull();
    });

    it('ignora chaves extras', async () => {
      const e = await create();
      const forged = { name: 'Novo', id: 'x', userId: 'y', archivedAt: '2026-01-01T00:00:00.000Z' , imageUrl: null};
      await repos.exercises.update(e.id, forged);
      expect(await repos.exercises.get(e.id)).toEqual({ ...e, name: 'Novo' });
    });

    it('rejeita catálogo, outro usuário, desconhecido e nome vazio', async () => {
      const e = await create();
      await expect(repos.exercises.update(BENCH_ID, { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update(OTHER_USER_EXERCISE.id, { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update('nao-existe', { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update(e.id, { name: '   ' })).rejects.toThrow();
      expect((await repos.exercises.get(e.id))?.name).toBe('Remada Pendlay');
    });

    it('notifica assinantes', async () => {
      const e = await create();
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.exercises.update(e.id, { name: 'Outro' });
      await eventually(() => calls > 0);
      off();
    });
  });
}
