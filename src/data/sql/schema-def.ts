/**
 * Fonte única do schema local. Gera as tabelas de teste (node:sqlite) e o Schema do PowerSync.
 * `id` (TEXT, chave) é implícito em toda tabela. created_at/updated_at ficam de fora de propósito:
 * o servidor os preenche, e o cliente nunca os envia.
 */
export type ColumnType = 'text' | 'integer' | 'real';
export type TableDef = Record<string, ColumnType>;

export const TABLES = {
  profiles: { display_name: 'text', unit_system: 'text', default_rest_seconds: 'integer', role: 'text', username: 'text', is_private: 'integer' },
  exercises: {
    user_id: 'text', name: 'text', tracking_type: 'text', primary_muscle: 'text',
    secondary_muscles: 'text', equipment: 'text', archived_at: 'text', image_url: 'text',
  },
  routines: { user_id: 'text', name: 'text', notes: 'text', position: 'integer', coach_id: 'text' },
  routine_exercises: {
    user_id: 'text', routine_id: 'text', exercise_id: 'text', position: 'integer',
    superset_group: 'integer', rest_seconds: 'integer', notes: 'text',
  },
  routine_sets: {
    user_id: 'text', routine_exercise_id: 'text', position: 'integer', set_type: 'text',
    target_weight_kg: 'real', target_reps: 'integer', target_reps_max: 'integer', target_duration_s: 'integer', target_distance_m: 'real',
  },
  workouts: {
    user_id: 'text', routine_id: 'text', name: 'text', notes: 'text', started_at: 'text', finished_at: 'text',
  },
  workout_exercises: {
    user_id: 'text', workout_id: 'text', exercise_id: 'text', position: 'integer',
    superset_group: 'integer', rest_seconds: 'integer', notes: 'text',
  },
  workout_sets: {
    user_id: 'text', workout_exercise_id: 'text', position: 'integer', set_type: 'text',
    weight_kg: 'real', reps: 'integer', duration_s: 'integer', distance_m: 'real', rpe: 'real', completed_at: 'text',
  },
  exercise_notes: { user_id: 'text', exercise_id: 'text', note: 'text' },
} as const satisfies Record<string, TableDef>;

export type TableName = keyof typeof TABLES;

/**
 * Tabelas só locais (PowerSync `localOnly`): nunca sobem nem descem no sync. Ficam fora de
 * `TABLES` para que o upload, a paridade com o servidor e o schema sincronizado nem as vejam.
 * `active_session` tem uma linha só (id fixo): o descanso em andamento deste aparelho (spec §8).
 */
export const LOCAL_ONLY_TABLES = {
  active_session: { workout_id: 'text', rest_ends_at: 'text' },
} as const satisfies Record<string, TableDef>;

export type LocalTableName = keyof typeof LOCAL_ONLY_TABLES;

/** Índices locais (as consultas do app rodam no SQLite do aparelho). */
export const INDEXES: Partial<Record<TableName, Record<string, string[]>>> = {
  exercises: { by_user: ['user_id'] },
  routines: { by_user: ['user_id'] },
  routine_exercises: { by_routine: ['routine_id'] },
  routine_sets: { by_routine_exercise: ['routine_exercise_id'] },
  workouts: { by_user: ['user_id'], by_started: ['started_at'], by_finished: ['finished_at'] },
  workout_exercises: { by_workout: ['workout_id'], by_exercise: ['exercise_id'] },
  workout_sets: { by_workout_exercise: ['workout_exercise_id'] },
  exercise_notes: { by_user: ['user_id'] },
};
