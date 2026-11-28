export type CrudOp = 'PUT' | 'PATCH' | 'DELETE';

/** Uma entrada da fila CRUD do PowerSync, já reduzida ao que o upload usa (ver `CrudEntry`). */
export interface CrudOperation {
  op: CrudOp;
  table: string;
  id: string;
  opData?: Record<string, unknown>;
}

export interface PgError {
  code?: string;
  message: string;
}

/** Destino do upload (Supabase em produção, fake nos testes). Devolve o erro em vez de lançar. */
export interface UploadTarget {
  upsert(table: string, row: Record<string, unknown> & { id: string }): Promise<PgError | null>;
  update(table: string, id: string, data: Record<string, unknown>): Promise<PgError | null>;
  remove(table: string, id: string): Promise<PgError | null>;
}

/** Spec §10: classes 22 (dado inválido) e 23 (constraint), mais 42501 (RLS/permissão), nunca vão passar. */
export function isPermanentError(error: PgError): boolean {
  return !!error.code && (/^2[23]/.test(error.code) || error.code === '42501');
}

const JSON_ARRAY_COLUMNS: Record<string, string[]> = { exercises: ['secondary_muscles'] };

/**
 * Converte colunas guardadas como JSON no SQLite para o tipo do Postgres. Um JSON inválido segue como
 * texto: o servidor o rejeita com erro da classe 22 (permanente), em vez de travar a fila com uma exceção.
 */
export function toServerRow(table: string, data: Record<string, unknown>): Record<string, unknown> {
  const row = { ...data };
  for (const column of JSON_ARRAY_COLUMNS[table] ?? []) {
    const value = row[column];
    if (typeof value !== 'string') continue;
    try {
      row[column] = JSON.parse(value);
    } catch {
      // mantém o texto original
    }
  }
  return row;
}

/**
 * Envia as operações na ordem. Erro permanente: chama `onDiscard` e segue. Erro transitório: lança,
 * para o PowerSync tentar de novo a transação inteira mais tarde.
 */
export async function uploadOperations(
  ops: CrudOperation[],
  target: UploadTarget,
  onDiscard: (op: CrudOperation, error: PgError) => void,
): Promise<void> {
  for (const op of ops) {
    const data = toServerRow(op.table, op.opData ?? {});
    const error =
      op.op === 'PUT'
        ? await target.upsert(op.table, { ...data, id: op.id })
        : op.op === 'PATCH'
          ? await target.update(op.table, op.id, data)
          : await target.remove(op.table, op.id);
    if (!error) continue;
    if (isPermanentError(error)) {
      onDiscard(op, error);
      continue;
    }
    throw new Error(`Falha transitória no upload (${error.code ?? 'sem código'}): ${error.message}`);
  }
}
