import type { AbstractPowerSyncDatabase } from '@powersync/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseConnector } from '@/data/powersync/connector';
import type { PgError } from '@/data/powersync/upload';

type Entry = { op: 'PUT' | 'PATCH' | 'DELETE'; table: string; id: string; opData?: Record<string, unknown> };

function fakeClient(error: PgError | null = null, session: { access_token: string; expires_at?: number } | null = null) {
  const calls: string[] = [];
  const result = Promise.resolve({ error });
  const client = {
    from: (table: string) => ({
      upsert: (row: { id: string }) => { calls.push(`upsert ${table} ${row.id}`); return result; },
      update: () => ({ eq: (_: string, id: string) => { calls.push(`update ${table} ${id}`); return result; } }),
      delete: () => ({ eq: (_: string, id: string) => { calls.push(`delete ${table} ${id}`); return result; } }),
    }),
    auth: { getSession: async () => ({ data: { session }, error: null }) },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

function fakeDb(crud: Entry[] | null) {
  const complete = jest.fn(async () => {});
  const db = { getNextCrudTransaction: async () => (crud ? { crud, complete } : null) };
  return { db: db as unknown as AbstractPowerSyncDatabase, complete };
}

const crud: Entry[] = [
  { op: 'PUT', table: 'workouts', id: 'w1', opData: { name: 'Push' } },
  { op: 'PATCH', table: 'workout_sets', id: 's1', opData: { reps: 9 } },
  { op: 'DELETE', table: 'routines', id: 'r1' },
];

describe('SupabaseConnector.uploadData', () => {
  it('envia a transação e a conclui', async () => {
    const { client, calls } = fakeClient();
    const { db, complete } = fakeDb(crud);
    await new SupabaseConnector(client, 'https://ps').uploadData(db);
    expect(calls).toEqual(['upsert workouts w1', 'update workout_sets s1', 'delete routines r1']);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('fila vazia: nada a fazer', async () => {
    const { client, calls } = fakeClient();
    await new SupabaseConnector(client, 'https://ps').uploadData(fakeDb(null).db);
    expect(calls).toEqual([]);
  });

  it('erro permanente: loga, conclui a transação', async () => {
    const { client } = fakeClient({ code: '42501', message: 'rls' });
    const { db, complete } = fakeDb(crud.slice(0, 1));
    const log = jest.fn();
    await new SupabaseConnector(client, 'https://ps', log).uploadData(db);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('descartado PUT workouts/w1: 42501'));
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('erro transitório: lança e não conclui a transação', async () => {
    const { client } = fakeClient({ code: '', message: 'TypeError: Failed to fetch' });
    const { db, complete } = fakeDb(crud);
    await expect(new SupabaseConnector(client, 'https://ps').uploadData(db)).rejects.toThrow('transitória');
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('SupabaseConnector.fetchCredentials', () => {
  it('null sem sessão', async () => {
    const { client } = fakeClient();
    await expect(new SupabaseConnector(client, 'https://ps').fetchCredentials()).resolves.toBeNull();
  });

  it('endpoint, token e expiração da sessão', async () => {
    const { client } = fakeClient(null, { access_token: 'jwt', expires_at: 1_800_000_000 });
    await expect(new SupabaseConnector(client, 'https://ps').fetchCredentials()).resolves.toEqual({
      endpoint: 'https://ps',
      token: 'jwt',
      expiresAt: new Date(1_800_000_000_000),
    });
  });
});
