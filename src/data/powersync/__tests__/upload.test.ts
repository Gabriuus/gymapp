import { isPermanentError, toServerRow, uploadOperations, type CrudOperation, type PgError, type UploadTarget } from '@/data/powersync/upload';

function fakeTarget(errors: Record<string, PgError | null> = {}) {
  const calls: string[] = [];
  const target: UploadTarget = {
    async upsert(table, row) { calls.push(`upsert ${table} ${JSON.stringify(row)}`); return errors[`${table}/${row.id}`] ?? null; },
    async update(table, id, data) { calls.push(`update ${table} ${id} ${JSON.stringify(data)}`); return errors[`${table}/${id}`] ?? null; },
    async remove(table, id) { calls.push(`remove ${table} ${id}`); return errors[`${table}/${id}`] ?? null; },
  };
  return { target, calls };
}

describe('isPermanentError', () => {
  it('classifica por código', () => {
    expect(isPermanentError({ code: '23505', message: '' })).toBe(true);
    expect(isPermanentError({ code: '22P02', message: '' })).toBe(true);
    expect(isPermanentError({ code: '42501', message: '' })).toBe(true);
    expect(isPermanentError({ code: '42P01', message: '' })).toBe(false);
    expect(isPermanentError({ code: 'PGRST301', message: '' })).toBe(false);
    expect(isPermanentError({ message: 'Failed to fetch' })).toBe(false);
  });
});

describe('toServerRow', () => {
  it('converte secondary_muscles de JSON para array', () => {
    expect(toServerRow('exercises', { name: 'X', secondary_muscles: '["a","b"]' })).toEqual({ name: 'X', secondary_muscles: ['a', 'b'] });
    expect(toServerRow('workouts', { name: 'X' })).toEqual({ name: 'X' });
    expect(toServerRow('exercises', { secondary_muscles: null })).toEqual({ secondary_muscles: null });
  });

  it('mantém JSON inválido como texto (o servidor rejeita com erro permanente)', () => {
    expect(toServerRow('exercises', { secondary_muscles: '[a' })).toEqual({ secondary_muscles: '[a' });
  });
});

describe('uploadOperations', () => {
  const ops: CrudOperation[] = [
    { op: 'PUT', table: 'workouts', id: 'w1', opData: { name: 'Push', user_id: 'u' } },
    { op: 'PATCH', table: 'workout_sets', id: 's1', opData: { reps: 9 } },
    { op: 'DELETE', table: 'routines', id: 'r1' },
  ];

  it('mapeia operações na ordem', async () => {
    const { target, calls } = fakeTarget();
    await uploadOperations(ops, target, jest.fn());
    expect(calls).toEqual([
      'upsert workouts {"name":"Push","user_id":"u","id":"w1"}',
      'update workout_sets s1 {"reps":9}',
      'remove routines r1',
    ]);
  });

  it('descarta erro permanente e continua', async () => {
    const { target, calls } = fakeTarget({ 'workout_sets/s1': { code: '23514', message: 'check' } });
    const onDiscard = jest.fn();
    await uploadOperations(ops, target, onDiscard);
    expect(onDiscard).toHaveBeenCalledWith(ops[1], { code: '23514', message: 'check' });
    expect(calls).toHaveLength(3);
  });

  it('interrompe em erro transitório', async () => {
    const { target, calls } = fakeTarget({ 'workout_sets/s1': { message: 'Failed to fetch' } });
    await expect(uploadOperations(ops, target, jest.fn())).rejects.toThrow('transitória');
    expect(calls).toHaveLength(2);
  });
});
