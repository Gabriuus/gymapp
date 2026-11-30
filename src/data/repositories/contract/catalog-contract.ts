import type { RoutineDetail } from '@/domain/types';
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, OTHER_USER_EXERCISE, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';

const routine = (id: string, name: string, position: number): RoutineDetail => ({
  id, name, notes: '', position,
  exercises: [
    { id: `${id}-e1`, exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
      { id: `${id}-s1`, position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: 10, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
      { id: `${id}-s2`, position: 1, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetRepsMax: 12, targetDurationS: null, targetDistanceM: null },
    ] },
  ],
});

export function describeCatalogContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — exercícios e rotinas`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    describe('ExerciseRepo', () => {
      it('lista o catálogo ordenado por nome', async () => {
        const list = await repos.exercises.list();
        expect(list.map((e) => e.name)).toEqual(['Barra fixa', 'Prancha', 'Supino reto (barra)']);
      });

      it('ordena com collation pt-BR (ignora caixa e acentos no nível primário)', async () => {
        await repos.exercises.create({ name: 'agachamento sumô', trackingType: 'weight_reps', primaryMuscle: 'pernas', secondaryMuscles: [], equipment: 'halteres' });
        expect((await repos.exercises.list()).map((e) => e.name)).toEqual([
          'agachamento sumô',
          'Barra fixa',
          'Prancha',
          'Supino reto (barra)',
        ]);
      });

      it('busca ignorando acentos e caixa', async () => {
        await repos.exercises.create({ name: 'Elevação lateral (halteres)', trackingType: 'weight_reps', primaryMuscle: 'ombros', secondaryMuscles: [], equipment: 'halteres' });
        expect((await repos.exercises.list({ query: 'ELEVACAO' })).map((e) => e.name)).toEqual(['Elevação lateral (halteres)']);
        expect((await repos.exercises.list({ query: 'supino' })).map((e) => e.id)).toEqual([BENCH_ID]);
      });

      it('filtra por músculo e equipamento', async () => {
        expect((await repos.exercises.list({ primaryMuscle: 'costas' })).map((e) => e.id)).toEqual([PULLUP_ID]);
        expect((await repos.exercises.list({ equipment: 'peso_corporal' })).map((e) => e.name)).toEqual(['Barra fixa', 'Prancha']);
      });

      it('cria exercício do usuário', async () => {
        const created = await repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });
        expect(created.userId).toBe(USER_ID);
        expect(created.archivedAt).toBeNull();
        expect(await repos.exercises.get(created.id)).toEqual(created);
      });

      it('create ignora propriedades extras (id e userId não podem ser forjados)', async () => {
        // Via variável: o TypeScript não faz checagem de propriedades extras, como aconteceria em runtime.
        const forged = { name: 'Forjado', trackingType: 'duration' as const, primaryMuscle: 'abdomen', secondaryMuscles: [] as string[], equipment: 'nenhum', id: 'x', userId: 'y' };
        const created = await repos.exercises.create(forged);
        expect(created.id).not.toBe('x');
        expect(created.userId).toBe(USER_ID);
        expect(created).toEqual({ id: created.id, userId: USER_ID, name: 'Forjado', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum', archivedAt: null , imageUrl: null});
        expect(await repos.exercises.get('x')).toBeNull();
      });

      it('arquiva exercício próprio e o oculta da lista padrão', async () => {
        const created = await repos.exercises.create({ name: 'Meu exercício', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum' });
        await repos.exercises.archive(created.id);
        expect((await repos.exercises.list()).some((e) => e.id === created.id)).toBe(false);
        const withArchived = await repos.exercises.list({ includeArchived: true });
        expect(withArchived.find((e) => e.id === created.id)?.archivedAt).not.toBeNull();
      });

      it('não arquiva exercício do catálogo global', async () => {
        await expect(repos.exercises.archive(BENCH_ID)).rejects.toThrow();
      });

      it('archive rejeita id desconhecido', async () => {
        await expect(repos.exercises.archive('nao-existe')).rejects.toThrow();
      });

      it('get retorna null para id desconhecido', async () => {
        expect(await repos.exercises.get('nao-existe')).toBeNull();
      });

      it('isola exercícios de outro usuário', async () => {
        const all = await repos.exercises.list({ includeArchived: true });
        expect(all.some((e) => e.id === OTHER_USER_EXERCISE.id)).toBe(false);
        expect(await repos.exercises.list({ query: 'alheio' })).toEqual([]);
        expect(await repos.exercises.get(OTHER_USER_EXERCISE.id)).toBeNull();
        await expect(repos.exercises.archive(OTHER_USER_EXERCISE.id)).rejects.toThrow();
      });
    });

    describe('RoutineRepo', () => {
      it('salva e obtém a rotina completa', async () => {
        const r = routine('r1', 'Push A', 0);
        await repos.routines.save(r);
        expect(await repos.routines.get('r1')).toEqual(r);
      });

      it('lista por position', async () => {
        await repos.routines.save(routine('r2', 'Pull A', 1));
        await repos.routines.save(routine('r1', 'Push A', 0));
        expect((await repos.routines.list()).map((r) => r.name)).toEqual(['Push A', 'Pull A']);
      });

      it('save substitui exercícios e séries (o que foi omitido some)', async () => {
        await repos.routines.save(routine('r1', 'Push A', 0));
        const updated: RoutineDetail = {
          ...routine('r1', 'Push A v2', 0),
          exercises: [{ id: 'r1-e9', exerciseId: PULLUP_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
        };
        await repos.routines.save(updated);
        expect(await repos.routines.get('r1')).toEqual(updated);
      });

      it('save que remove uma série a descarta', async () => {
        const r = routine('r1', 'Push A', 0);
        await repos.routines.save(r);
        const dropped: RoutineDetail = { ...r, exercises: [{ ...r.exercises[0], sets: [r.exercises[0].sets[1]] }] };
        await repos.routines.save(dropped);
        const got = await repos.routines.get('r1');
        expect(got?.exercises[0].sets.map((s) => s.id)).toEqual(['r1-s2']);
      });

      it('exclui', async () => {
        await repos.routines.save(routine('r1', 'Push A', 0));
        await repos.routines.delete('r1');
        expect(await repos.routines.get('r1')).toBeNull();
        expect(await repos.routines.list()).toEqual([]);
      });

      it('delete é idempotente para id desconhecido', async () => {
        await expect(repos.routines.delete('nao-existe')).resolves.toBeUndefined();
      });
    });
  });
}
