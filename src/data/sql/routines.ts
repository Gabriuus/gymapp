import type { RoutineDetail } from '@/domain/types';
import type { RoutineRepo } from '../repositories/types';
import { updateChanged } from './patch';
import { placeholders, toRoutineSet, type RoutineExerciseRow, type RoutineRow, type RoutineSetRow } from './rows';
import type { SqlDb, SqlExecutor, SqlParam } from './types';

const RE_COLS = 'id, routine_id, exercise_id, position, superset_group, rest_seconds, notes';
const RS_COLS = 'id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_reps_max, target_duration_s, target_distance_m';

const readExercises = (ex: SqlExecutor, routineId: string, userId: string) =>
  ex.getAll<RoutineExerciseRow>(`SELECT ${RE_COLS} FROM routine_exercises WHERE routine_id = ? AND user_id = ? ORDER BY position, id`, [routineId, userId]);

const readSets = async (ex: SqlExecutor, exerciseIds: string[], userId: string) =>
  exerciseIds.length === 0 ? [] : ex.getAll<RoutineSetRow>(
    `SELECT ${RS_COLS} FROM routine_sets WHERE user_id = ? AND routine_exercise_id IN (${placeholders(exerciseIds.length)}) ORDER BY position, id`,
    [userId, ...exerciseIds],
  );

async function deleteChildren(tx: SqlExecutor, routineId: string, userId: string) {
  await tx.execute(
    'DELETE FROM routine_sets WHERE user_id = ? AND routine_exercise_id IN (SELECT id FROM routine_exercises WHERE routine_id = ? AND user_id = ?)',
    [userId, routineId, userId],
  );
  await tx.execute('DELETE FROM routine_exercises WHERE routine_id = ? AND user_id = ?', [routineId, userId]);
}

async function insertRow(tx: SqlExecutor, table: string, id: string, userId: string, cols: Record<string, SqlParam>) {
  const names = Object.keys(cols);
  await tx.execute(
    `INSERT INTO ${table} (id, user_id, ${names.join(', ')}) VALUES (${placeholders(names.length + 2)})`,
    [id, userId, ...Object.values(cols)],
  );
}

export function sqlRoutineRepo(db: SqlDb, userId: string): RoutineRepo {
  return {
    async list() {
      const rows = await db.getAll<RoutineRow>('SELECT id, name, notes, position FROM routines WHERE user_id = ? ORDER BY position, id', [userId]);
      return rows.map((r) => ({ id: r.id, name: r.name, notes: r.notes ?? '', position: r.position }));
    },

    async get(id) {
      const r = await db.getOptional<RoutineRow>('SELECT id, name, notes, position FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      if (!r) return null;
      const exercises = await readExercises(db, id, userId);
      const sets = await readSets(db, exercises.map((e) => e.id), userId);
      return {
        id: r.id,
        name: r.name,
        notes: r.notes ?? '',
        position: r.position,
        exercises: exercises.map((e) => ({
          id: e.id,
          exerciseId: e.exercise_id,
          position: e.position,
          supersetGroup: e.superset_group,
          restSeconds: e.rest_seconds,
          notes: e.notes ?? '',
          sets: sets.filter((s) => s.routine_exercise_id === e.id).map(toRoutineSet),
        })),
      };
    },

    /**
     * Diferencial: cada linha escrita vira uma operação enviada ao servidor (PowerSync), então só
     * apaga o que saiu de `detail`, só atualiza colunas que mudaram e só insere ids novos.
     * Ordem: séries removidas, rotina, cada exercício seguido das suas séries e, por último, os
     * exercícios removidos (o servidor apaga em cascata as séries que ainda apontam para eles).
     */
    async save(detail: RoutineDetail) {
      await db.writeTransaction(async (tx) => {
        const existing = await tx.getOptional<RoutineRow>('SELECT id, name, notes, position FROM routines WHERE id = ? AND user_id = ?', [detail.id, userId]);
        const oldExercises = existing ? await readExercises(tx, detail.id, userId) : [];
        const oldSets = await readSets(tx, oldExercises.map((e) => e.id), userId);
        const oldExerciseById = new Map(oldExercises.map((e) => [e.id, e]));
        const oldSetById = new Map(oldSets.map((s) => [s.id, s]));
        const keepExercises = new Set(detail.exercises.map((e) => e.id));
        const keepSets = new Set(detail.exercises.flatMap((e) => e.sets.map((s) => s.id)));

        for (const s of oldSets) {
          if (!keepSets.has(s.id)) await tx.execute('DELETE FROM routine_sets WHERE id = ? AND user_id = ?', [s.id, userId]);
        }
        const routine = { name: detail.name, notes: detail.notes, position: detail.position };
        if (existing) {
          await updateChanged(tx, 'routines', detail.id, userId, { ...existing }, routine);
        } else {
          await tx.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', [detail.id, userId, routine.name, routine.notes, routine.position]);
        }

        for (const e of detail.exercises) {
          const exerciseCols: Record<string, SqlParam> = {
            routine_id: detail.id, exercise_id: e.exerciseId, position: e.position,
            superset_group: e.supersetGroup, rest_seconds: e.restSeconds, notes: e.notes,
          };
          const oldExercise = oldExerciseById.get(e.id);
          if (oldExercise) await updateChanged(tx, 'routine_exercises', e.id, userId, { ...oldExercise }, exerciseCols);
          else await insertRow(tx, 'routine_exercises', e.id, userId, exerciseCols);

          for (const s of e.sets) {
            const setCols: Record<string, SqlParam> = {
              routine_exercise_id: e.id, position: s.position, set_type: s.setType, target_weight_kg: s.targetWeightKg,
              target_reps: s.targetReps, target_reps_max: s.targetRepsMax, target_duration_s: s.targetDurationS, target_distance_m: s.targetDistanceM,
            };
            const oldSet = oldSetById.get(s.id);
            if (oldSet) await updateChanged(tx, 'routine_sets', s.id, userId, { ...oldSet }, setCols);
            else await insertRow(tx, 'routine_sets', s.id, userId, setCols);
          }
        }

        // Por último: no servidor, apagar um routine_exercise apaga em cascata as séries que ainda
        // apontam para ele. As séries movidas para outro exercício já subiram o UPDATE acima.
        for (const e of oldExercises) {
          if (!keepExercises.has(e.id)) await tx.execute('DELETE FROM routine_exercises WHERE id = ? AND user_id = ?', [e.id, userId]);
        }
      });
    },

    async delete(id) {
      await db.writeTransaction(async (tx) => {
        await deleteChildren(tx, id, userId);
        await tx.execute('DELETE FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      });
    },

    async coachOf(id) {
      const row = await db.getOptional<{ coach_id: string | null }>('SELECT coach_id FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      return row?.coach_id ?? null;
    },
  };
}
