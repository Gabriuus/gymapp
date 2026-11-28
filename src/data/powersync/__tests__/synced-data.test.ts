import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector } from '@powersync/common';
import { dbFilenameFor, openSyncedDataWith, type SyncedDataDeps } from '@/data/powersync/synced-data';

// Os padrões de produção (Supabase, env, banco nativo) não carregam no Jest; os testes injetam tudo.
jest.mock('@/services/supabase', () => ({ supabase: {} }));
jest.mock('@/services/env', () => ({ env: { powersyncUrl: 'http://x' } }));
jest.mock('@/services/last-user', () => ({ clearLastUser: jest.fn() }));
jest.mock('@/data/powersync/open-database', () => ({ openDatabase: jest.fn() }));

function setup(pending: number, signOutOk = true) {
  const calls: string[] = [];
  const db = {
    init: async () => void calls.push('init'),
    connect: async () => void calls.push('connect'),
    close: async () => void calls.push('close'),
    getUploadQueueStats: async () => ({ count: pending }),
    disconnectAndClear: async () => void calls.push('disconnectAndClear'),
    currentStatus: { connected: false, dataFlowStatus: {} },
    registerListener: () => () => undefined,
    onChange: () => () => undefined,
  };
  const deps: SyncedDataDeps = {
    openDatabase: (filename) => {
      calls.push(`open ${filename}`);
      return db as unknown as AbstractPowerSyncDatabase;
    },
    connector: () => ({}) as PowerSyncBackendConnector,
    signOut: async () => {
      calls.push('signOut');
      return signOutOk ? { ok: true } : { ok: false, message: 'falhou' };
    },
    clearLastUser: async () => void calls.push('clearLastUser'),
    log: () => undefined,
  };
  return { calls, deps };
}

describe('openSyncedDataWith', () => {
  it('abre um arquivo por usuário e conecta em segundo plano', async () => {
    const { calls, deps } = setup(0);
    await openSyncedDataWith(deps, 'abc');
    expect(calls).toEqual([`open ${dbFilenameFor('abc')}`, 'init', 'connect']);
    expect(dbFilenameFor('abc')).toBe('treinos-abc.db');
  });

  it('sem pendências: sai, limpa o banco e o último usuário, nessa ordem', async () => {
    const { calls, deps } = setup(0);
    const data = await openSyncedDataWith(deps, 'u1');
    calls.length = 0;
    expect(await data.signOutAndClear()).toEqual({ status: 'done' });
    expect(calls).toEqual(['signOut', 'disconnectAndClear', 'clearLastUser']);
  });

  it('com pendências e sem force: não toca em nada e devolve a contagem', async () => {
    const { calls, deps } = setup(3);
    const data = await openSyncedDataWith(deps, 'u1');
    calls.length = 0;
    expect(await data.signOutAndClear()).toEqual({ status: 'pending', count: 3 });
    expect(calls).toEqual([]);
  });

  it('com pendências e force: prossegue', async () => {
    const { calls, deps } = setup(3);
    const data = await openSyncedDataWith(deps, 'u1');
    calls.length = 0;
    expect(await data.signOutAndClear({ force: true })).toEqual({ status: 'done' });
    expect(calls).toEqual(['signOut', 'disconnectAndClear', 'clearLastUser']);
  });

  it('se o signOut falhar, não apaga o banco', async () => {
    const { calls, deps } = setup(0, false);
    const data = await openSyncedDataWith(deps, 'u1');
    calls.length = 0;
    await expect(data.signOutAndClear()).rejects.toThrow('falhou');
    expect(calls).toEqual(['signOut']);
  });

  it('close durante a limpeza espera ela terminar', async () => {
    const { calls, deps } = setup(0);
    const data = await openSyncedDataWith(deps, 'u1');
    calls.length = 0;
    const out = data.signOutAndClear();
    await data.close();
    await out;
    expect(calls).toEqual(['signOut', 'disconnectAndClear', 'clearLastUser', 'close']);
  });
});
