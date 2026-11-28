import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector } from '@powersync/common';
import { openSyncedDataWith, type SyncedDataDeps } from '@/data/powersync/synced-data';

// Os padrões de produção (Supabase, env, banco nativo) não carregam no Jest; o teste injeta tudo.
jest.mock('@/services/supabase', () => ({ supabase: {} }));
jest.mock('@/services/env', () => ({ env: { powersyncUrl: 'http://x' } }));
jest.mock('@/services/last-user', () => ({ clearLastUser: jest.fn() }));
jest.mock('@/data/powersync/open-database', () => ({ openDatabase: jest.fn() }));

function fakeDb() {
  const executed: unknown[][] = [];
  const db = {
    init: async () => undefined,
    connect: async () => undefined,
    close: async () => undefined,
    execute: async (_sql: string, params: unknown[] = []) => {
      executed.push(params);
      return {};
    },
    getAll: async () => [],
    getOptional: async () => null,
    writeTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    onChange: () => () => undefined,
    registerListener: () => () => undefined,
    currentStatus: { connected: false, dataFlowStatus: {} },
    getUploadQueueStats: async () => ({ count: 0 }),
  };
  return { db, executed };
}

describe('openSyncedDataWith — ids', () => {
  it('cria registros com o gerador de ids injetado', async () => {
    const { db, executed } = fakeDb();
    const deps: SyncedDataDeps = {
      openDatabase: () => db as unknown as AbstractPowerSyncDatabase,
      connector: () => ({}) as PowerSyncBackendConnector,
      signOut: async () => ({ ok: true }),
      clearLastUser: async () => undefined,
      newId: () => 'id-fixo',
      log: () => undefined,
    };
    const data = await openSyncedDataWith(deps, 'u1');
    const created = await data.repos.exercises.create({
      name: 'Meu exercício', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: [], equipment: 'barra',
    });
    expect(created.id).toBe('id-fixo');
    expect(executed[0][0]).toBe('id-fixo');
  });
});
