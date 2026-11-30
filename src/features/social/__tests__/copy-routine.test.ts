import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import type { Exercise, RoutineDetail } from '@/domain/types';
import { copyRoutine } from '@/features/social/copy-routine';
import { testRepos } from '@/testing/render';

const theirs: Exercise = {
  id: 'their-ex', userId: 'other', name: 'Remada Pendlay', trackingType: 'weight_reps',
  primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra', archivedAt: null, imageUrl: null,
};

const source: RoutineDetail = {
  id: 'r-other', name: 'Pull', notes: 'Foco nas costas', position: 3,
  exercises: [
    { id: 'x1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 90, notes: 'Pausa', sets: [
      { id: 's1', position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 8, targetRepsMax: 12, targetDurationS: null, targetDistanceM: null },
    ] },
    { id: 'x2', exerciseId: 'their-ex', position: 1, supersetGroup: 1, restSeconds: null, notes: '', sets: [] },
    { id: 'x3', exerciseId: 'their-ex', position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    { id: 'x4', exerciseId: 'sumiu', position: 3, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
  ],
};

function ids() {
  let n = 0;
  return () => `novo-${++n}`;
}

describe('copyRoutine', () => {
  it('copia com ids novos, mantém o catálogo e cria o personalizado uma vez', async () => {
    const repos = testRepos();
    await repos.routines.save({ id: 'mine', name: 'Minha', notes: '', position: 0, exercises: [] });
    const id = await copyRoutine(repos, source, [theirs], ids());
    const copy = (await repos.routines.get(id))!;
    expect(copy.id).not.toBe('r-other');
    expect(copy).toMatchObject({ name: 'Pull', notes: 'Foco nas costas', position: 1 });
    expect(copy.exercises).toHaveLength(3);
    expect(copy.exercises[0]).toMatchObject({ exerciseId: BENCH_ID, supersetGroup: 1, restSeconds: 90, notes: 'Pausa' });
    expect(copy.exercises[0].sets[0]).toMatchObject({ targetReps: 8, targetRepsMax: 12, targetWeightKg: 60 });
    expect(copy.exercises[0].sets[0].id).not.toBe('s1');
    const mine = (await repos.exercises.list()).filter((e) => e.userId !== null);
    expect(mine.map((e) => e.name)).toEqual(['Remada Pendlay']);
    expect(copy.exercises[1].exerciseId).toBe(mine[0].id);
    expect(copy.exercises[2].exerciseId).toBe(mine[0].id);
  });

  it('reaproveita um personalizado seu com o mesmo nome e tipo', async () => {
    const repos = testRepos();
    const existing = await repos.exercises.create({ name: 'remada pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    const id = await copyRoutine(repos, source, [theirs], ids());
    const copy = (await repos.routines.get(id))!;
    expect(copy.exercises[1].exerciseId).toBe(existing.id);
    expect((await repos.exercises.list()).filter((e) => e.userId !== null)).toHaveLength(1);
  });

  it('com o mesmo nome mas outro tipo, cria um novo', async () => {
    const repos = testRepos();
    await repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'duration', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    await copyRoutine(repos, source, [theirs], ids());
    expect((await repos.exercises.list()).filter((e) => e.userId !== null)).toHaveLength(2);
  });
});
