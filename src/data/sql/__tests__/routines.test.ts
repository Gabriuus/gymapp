/** @jest-environment node */
import type { RoutineDetail, RoutineSet } from '@/domain/types';
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { BENCH_ID, GLOBAL_EXERCISES, OTHER_USER_ID, PULLUP_ID, USER_ID } from '@/data/repositories/contract/fixtures';

const set = (id: string, position: number): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: 62.5, targetReps: 8, targetRepsMax: null, targetDurationS: null, targetDistanceM: null,
});

const base = (): RoutineDetail => ({
  id: 'r1',
  name: 'Push',
  notes: '',
  position: 0,
  exercises: [
    { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 90, notes: '', sets: [set('rs1', 0), set('rs2', 1)] },
    { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: 1, restSeconds: null, notes: 'x', sets: [set('rs3', 0), set('rs4', 1)] },
  ],
});

/**
 * No PowerSync cada linha escrita vira uma operação CRUD enviada ao Supabase, uma chamada HTTP
 * por vez. O save tem que escrever só o que mudou.
 */
describe('sql — routines.save escreve só a diferença', () => {
  async function setup() {
    const db = createNodeSqliteDb({ logWrites: true });
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await repos.routines.save(base());
    db.writes.length = 0;
    return { db, repos };
  }

  it('rotina inalterada não escreve nada', async () => {
    const { db, repos } = await setup();
    await repos.routines.save(base());
    expect(db.writes).toEqual([]);
    expect(await repos.routines.get('r1')).toEqual(base());
  });

  it('mudar targetReps de uma série emite exatamente um UPDATE', async () => {
    const { db, repos } = await setup();
    const next = base();
    next.exercises[0].sets[1].targetReps = 10;
    await repos.routines.save(next);
    expect(db.writes).toEqual(['UPDATE routine_sets SET target_reps = ? WHERE id = ? AND user_id = ?']);
    expect(await repos.routines.get('r1')).toEqual(next);
  });

  it('remover um exercício apaga exatamente ele e suas séries (séries primeiro)', async () => {
    const { db, repos } = await setup();
    const next = base();
    next.exercises.pop();
    await repos.routines.save(next);
    expect(db.writes).toEqual([
      'DELETE FROM routine_sets WHERE id = ? AND user_id = ?',
      'DELETE FROM routine_sets WHERE id = ? AND user_id = ?',
      'DELETE FROM routine_exercises WHERE id = ? AND user_id = ?',
    ]);
    expect(await db.getAll('SELECT id FROM routine_sets ORDER BY id')).toEqual([{ id: 'rs1' }, { id: 'rs2' }]);
    expect(await db.getAll('SELECT id FROM routine_exercises')).toEqual([{ id: 're1' }]);
    expect(await repos.routines.get('r1')).toEqual(next);
  });

  it('mudar só a rotina emite um UPDATE na rotina', async () => {
    const { db, repos } = await setup();
    await repos.routines.save({ ...base(), name: 'Push B' });
    expect(db.writes).toEqual(['UPDATE routines SET name = ? WHERE id = ? AND user_id = ?']);
  });

  it('série movida para outro exercício atualiza routine_exercise_id, mesmo saindo de exercício removido', async () => {
    const { db, repos } = await setup();
    const next = base();
    const [moved] = next.exercises[1].sets.splice(0, 1);
    next.exercises[0].sets.push({ ...moved, position: 2 });
    await repos.routines.save(next);
    expect(db.writes).toEqual(['UPDATE routine_sets SET routine_exercise_id = ?, position = ? WHERE id = ? AND user_id = ?']);
    expect(await repos.routines.get('r1')).toEqual(next);

    db.writes.length = 0;
    const dropped = structuredClone(next);
    dropped.exercises.pop();
    dropped.exercises[0].sets.push({ ...set('rs4', 3) });
    await repos.routines.save(dropped);
    // O servidor apaga em cascata as séries de um routine_exercise apagado: a série precisa sair
    // dele (UPDATE) antes de o DELETE do exercício subir, senão some no servidor.
    expect(db.writes).toEqual([
      'UPDATE routine_sets SET routine_exercise_id = ?, position = ? WHERE id = ? AND user_id = ?',
      'DELETE FROM routine_exercises WHERE id = ? AND user_id = ?',
    ]);
    expect(await repos.routines.get('r1')).toEqual(dropped);
  });

  it('apaga exercícios removidos por último: séries removidas, inserts e updates, e só então o DELETE do exercício', async () => {
    const { db, repos } = await setup();
    const next = base();
    // re2 sai; rs3 vai para um exercício novo (re3), rs4 sai junto com re2, re1 muda o descanso.
    const [removed] = next.exercises.splice(1, 1);
    next.exercises[0].restSeconds = 60;
    next.exercises.push({
      id: 're3', exerciseId: PULLUP_ID, position: 1, supersetGroup: null, restSeconds: null, notes: '',
      sets: [{ ...removed.sets[0], position: 0 }],
    });
    await repos.routines.save(next);
    expect(db.writes).toEqual([
      'DELETE FROM routine_sets WHERE id = ? AND user_id = ?',
      'UPDATE routine_exercises SET rest_seconds = ? WHERE id = ? AND user_id = ?',
      expect.stringMatching(/^INSERT INTO routine_exercises/),
      'UPDATE routine_sets SET routine_exercise_id = ? WHERE id = ? AND user_id = ?',
      'DELETE FROM routine_exercises WHERE id = ? AND user_id = ?',
    ]);
    expect(await repos.routines.get('r1')).toEqual(next);
  });

  it('adicionar exercício e série insere só eles', async () => {
    const { db, repos } = await setup();
    const next = base();
    next.exercises.push({ id: 're3', exerciseId: BENCH_ID, position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [set('rs5', 0)] });
    await repos.routines.save(next);
    expect(db.writes).toHaveLength(2);
    expect(db.writes[0]).toMatch(/^INSERT INTO routine_exercises/);
    expect(db.writes[1]).toMatch(/^INSERT INTO routine_sets/);
    expect(await repos.routines.get('r1')).toEqual(next);
  });

  it('série de outro usuário sob o mesmo routine_exercise_id não aparece nem é tocada', async () => {
    const { db, repos } = await setup();
    await db.execute(
      'INSERT INTO routine_sets (id, user_id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_duration_s, target_distance_m) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['alheia', OTHER_USER_ID, 're1', 0, 'normal', 100, 1, null, null],
    );
    db.writes.length = 0;
    expect(await repos.routines.get('r1')).toEqual(base());
    await repos.routines.save(base());
    expect(db.writes).toEqual([]);
    await repos.routines.delete('r1');
    expect(await db.getAll('SELECT id FROM routine_sets')).toEqual([{ id: 'alheia' }]);
  });
});
