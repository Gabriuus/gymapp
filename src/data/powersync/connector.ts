import type { AbstractPowerSyncDatabase, CrudEntry, PowerSyncBackendConnector, PowerSyncCredentials } from '@powersync/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { uploadOperations, type CrudOperation, type UploadTarget } from './upload';

/** `UploadTarget` sobre o PostgREST do Supabase. O cliente devolve `{ error }` em vez de lançar. */
export function supabaseUploadTarget(client: SupabaseClient): UploadTarget {
  return {
    async upsert(table, row) {
      return (await client.from(table).upsert(row)).error;
    },
    async update(table, id, data) {
      return (await client.from(table).update(data).eq('id', id)).error;
    },
    async remove(table, id) {
      return (await client.from(table).delete().eq('id', id)).error;
    },
  };
}

/** `CrudEntry.op` é o enum `UpdateType` (valores 'PUT' | 'PATCH' | 'DELETE'). */
export const toCrudOperation = (entry: CrudEntry): CrudOperation => ({
  op: entry.op,
  table: entry.table,
  id: entry.id,
  opData: entry.opData,
});

export class SupabaseConnector implements PowerSyncBackendConnector {
  constructor(
    private readonly client: SupabaseClient,
    private readonly powersyncUrl: string,
    private readonly log: (message: string) => void = console.warn,
  ) {}

  /** `null` sem sessão (deslogado). Erro ao obter a sessão lança: o PowerSync tenta de novo depois. */
  async fetchCredentials(): Promise<PowerSyncCredentials | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) return null;
    return {
      endpoint: this.powersyncUrl,
      token: data.session.access_token,
      expiresAt: data.session.expires_at ? new Date(data.session.expires_at * 1000) : undefined,
    };
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const transaction = await database.getNextCrudTransaction();
    if (!transaction) return;
    await uploadOperations(
      transaction.crud.map(toCrudOperation),
      supabaseUploadTarget(this.client),
      (op, error) => this.log(`[sync] descartado ${op.op} ${op.table}/${op.id}: ${error.code} ${error.message}`),
    );
    await transaction.complete();
  }
}
