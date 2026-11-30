import { normalizeSearch } from '@/domain/text';
import type { Exercise } from '@/domain/types';
import type { ExerciseFilter, ExercisePatch, ExerciseRepo, NewExercise } from '../repositories/types';
import { notFound } from './errors';
import { toExercise, type ExerciseRow } from './rows';
import type { SqlDb, SqlParam } from './types';

const collator = new Intl.Collator('pt-BR');
const COLUMNS = 'id, user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment, archived_at, image_url';

export function sqlExerciseRepo(db: SqlDb, userId: string, newId: () => string, now: () => Date): ExerciseRepo {
  const visible = '(user_id IS NULL OR user_id = ?)';
  const isAdmin = async () =>
    (await db.getOptional<{ role: string | null }>('SELECT role FROM profiles WHERE id = ?', [userId]))?.role === 'admin';

  return {
    async list(filter: ExerciseFilter = {}) {
      const where = [visible];
      const params: SqlParam[] = [userId];
      if (!filter.includeArchived) where.push('archived_at IS NULL');
      if (filter.primaryMuscle) {
        where.push('primary_muscle = ?');
        params.push(filter.primaryMuscle);
      }
      if (filter.equipment) {
        where.push('equipment = ?');
        params.push(filter.equipment);
      }
      const rows = await db.getAll<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE ${where.join(' AND ')}`, params);
      const query = filter.query ? normalizeSearch(filter.query) : '';
      return rows
        .map(toExercise)
        .filter((e) => !query || normalizeSearch(e.name).includes(query))
        .sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    },

    async get(id) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      return row ? toExercise(row) : null;
    },

    async create(input: NewExercise, opts: { catalog?: boolean } = {}) {
      if (opts.catalog && !(await isAdmin())) throw new Error('Apenas o admin cria exercícios do catálogo');
      const owner = opts.catalog ? null : userId;
      const exercise: Exercise = {
        id: newId(),
        userId: owner,
        name: input.name,
        trackingType: input.trackingType,
        primaryMuscle: input.primaryMuscle,
        secondaryMuscles: [...input.secondaryMuscles],
        equipment: input.equipment,
        archivedAt: null, imageUrl: null,
      };
      await db.execute(
        `INSERT INTO exercises (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [exercise.id, owner, exercise.name, exercise.trackingType, exercise.primaryMuscle, JSON.stringify(exercise.secondaryMuscles), exercise.equipment, null, null],
      );
      return exercise;
    },

    async update(id, patch: ExercisePatch) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      if (!row) throw notFound('Exercício', id);
      if (row.user_id === null && !(await isAdmin())) throw new Error('Exercícios do catálogo não podem ser editados');
      const name = patch.name === undefined ? undefined : patch.name.trim();
      if (name === '') throw new Error('Nome do exercício não pode ficar vazio');
      const sets: string[] = [];
      const params: SqlParam[] = [];
      const put = (column: string, value: SqlParam) => {
        sets.push(`${column} = ?`);
        params.push(value);
      };
      if (name !== undefined) put('name', name);
      if (patch.trackingType !== undefined) put('tracking_type', patch.trackingType);
      if (patch.primaryMuscle !== undefined) put('primary_muscle', patch.primaryMuscle);
      if (patch.secondaryMuscles !== undefined) put('secondary_muscles', JSON.stringify(patch.secondaryMuscles));
      if (patch.equipment !== undefined) put('equipment', patch.equipment);
      if (patch.imageUrl !== undefined) put('image_url', patch.imageUrl);
      if (sets.length === 0) return;
      await db.execute(`UPDATE exercises SET ${sets.join(', ')} WHERE id = ? AND (user_id = ? OR user_id IS NULL)`, [...params, id, userId]);
    },

    async archive(id) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      if (!row) throw notFound('Exercício', id);
      if (row.user_id === null) throw new Error('Exercícios do catálogo não podem ser arquivados');
      await db.execute('UPDATE exercises SET archived_at = ? WHERE id = ? AND user_id = ?', [now().toISOString(), id, userId]);
    },
  };
}
