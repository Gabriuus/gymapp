import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector } from '@powersync/common';
import { signOut } from '@/services/auth';
import { env } from '@/services/env';
import { appNewId } from '@/services/ids';
import { clearLastUser } from '@/services/last-user';
import { planSignOut } from '@/services/sign-out-plan';
import { supabase } from '@/services/supabase';
import type { AuthResult } from '@/services/auth';
import type { Repos } from '../repositories/types';
import { createSqlRepos } from '../sql';
import { SupabaseConnector } from './connector';
import { openDatabase } from './open-database';
import { powerSyncSqlDb } from './powersync-sql-db';
import { appSchema } from './schema';
import { syncLabel, type SyncLabel } from './sync-label';

export type { SyncLabel };

export type SignOutResult = { status: 'done' } | { status: 'pending'; count: number };

/** Dados locais sincronizados de um usuário. Única porta do app para o PowerSync (spec §4). */
export interface SyncedData {
  repos: Repos;
  /** Chama `cb` com o rótulo atual e a cada mudança de conexão, upload ou dados. */
  subscribeLabel(cb: (label: SyncLabel) => void): () => void;
  /** Chama `cb` com a última mensagem de erro de download/upload do sync (ou null) a cada mudança de status. */
  subscribeSyncError(cb: (message: string | null) => void): () => void;
  /** Operações locais ainda não enviadas ao servidor. */
  pendingUploads(): Promise<number>;
  /**
   * Sai e apaga os dados locais. Com alterações pendentes e sem `force`, não faz nada e devolve
   * `{ status: 'pending', count }` para a tela pedir confirmação.
   */
  signOutAndClear(opts?: { force?: boolean }): Promise<SignOutResult>;
  close(): Promise<void>;
}

export interface SyncedDataDeps {
  openDatabase(filename: string): AbstractPowerSyncDatabase;
  connector(): PowerSyncBackendConnector;
  /** Encerra a sessão local (não pode depender de rede). */
  signOut(): Promise<AuthResult>;
  clearLastUser(): Promise<void>;
  /** Gerador de ids dos registros novos. Padrão: `appNewId` (expo-crypto). */
  newId?: () => string;
  log?: (message: string, error?: unknown) => void;
}

/** Um arquivo por usuário: trocar de conta nunca mistura nem apaga os dados de outro. */
export const dbFilenameFor = (userId: string) => `treinos-${userId}.db`;

const defaultDeps = (): SyncedDataDeps => ({
  openDatabase: (filename) => openDatabase(appSchema, filename),
  connector: () => new SupabaseConnector(supabase, env.powersyncUrl),
  signOut,
  clearLastUser,
  newId: appNewId,
});

export function openSyncedData(userId: string): Promise<SyncedData> {
  return openSyncedDataWith(defaultDeps(), userId);
}

/** Abre o banco local; a conexão do sync segue em segundo plano (offline-first). */
export async function openSyncedDataWith(deps: SyncedDataDeps, userId: string): Promise<SyncedData> {
  const log = deps.log ?? ((message, error) => console.warn(message, error));
  const db = deps.openDatabase(dbFilenameFor(userId));
  try {
    await db.init();
  } catch (e) {
    await db.close().catch(() => undefined);
    throw e;
  }
  const connector = deps.connector();
  db.connect(connector).catch((e) => log('[data] falha ao conectar o sync', e));

  const sqlDb = powerSyncSqlDb(db);
  const repos = createSqlRepos({ db: sqlDb, userId, newId: deps.newId });
  let clearing: Promise<SignOutResult> | null = null;

  const pendingUploads = async () => (await db.getUploadQueueStats()).count;

  const doSignOut = async (force: boolean): Promise<SignOutResult> => {
    const count = await pendingUploads();
    if (planSignOut(count, force) === 'confirm') return { status: 'pending', count };
    // Sessão primeiro: com escopo local não falha offline, e se o resto falhar o usuário já saiu
    // (os dados ficam no arquivo dele, nunca expostos a outra conta).
    const result = await deps.signOut();
    if (!result.ok) throw new Error(result.message);
    await db.disconnectAndClear();
    await deps.clearLastUser();
    return { status: 'done' };
  };

  return {
    repos,
    pendingUploads,
    subscribeLabel(cb) {
      let active = true;
      const refresh = async () => {
        try {
          const count = await pendingUploads();
          if (!active) return;
          const status = db.currentStatus;
          cb(syncLabel({ connected: status.connected, uploading: status.dataFlowStatus?.uploading ?? false }, count));
        } catch {
          // Banco fechando (logout/troca de usuário): ignora.
        }
      };
      void refresh();
      const offStatus = db.registerListener({ statusChanged: () => void refresh() });
      const offData = sqlDb.onChange(() => void refresh());
      return () => {
        active = false;
        offStatus();
        offData();
      };
    },
    subscribeSyncError(cb) {
      const report = () => {
        const flow = db.currentStatus.dataFlowStatus;
        const error = flow?.downloadError ?? flow?.uploadError;
        cb(error ? (error.message || String(error)) : null);
      };
      report();
      return db.registerListener({ statusChanged: report });
    },
    signOutAndClear(opts = {}) {
      if (clearing) return clearing;
      const run = doSignOut(opts.force ?? false);
      clearing = run;
      const reset = () => {
        clearing = null;
      };
      run.then(reset, reset);
      return run;
    },
    async close() {
      // O signOut desmonta a tela, que fecha o banco: espera a limpeza terminar antes.
      if (clearing) await clearing.catch(() => undefined);
      await db.close();
    },
  };
}
