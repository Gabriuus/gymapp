import type { SqlExecutor, SqlParam } from './types';

/**
 * UPDATE só das colunas de `next` cujo valor difere de `current`; nada muda, nada é escrito.
 * No PowerSync cada escrita vira uma operação enviada ao servidor, então escrever o mesmo valor
 * não é de graça.
 */
export async function updateChanged(
  tx: SqlExecutor,
  table: string,
  id: string,
  userId: string,
  current: Record<string, unknown>,
  next: Record<string, SqlParam>,
): Promise<void> {
  const changed = Object.entries(next).filter(([column, value]) => current[column] !== value);
  if (changed.length === 0) return;
  await tx.execute(
    `UPDATE ${table} SET ${changed.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ? AND user_id = ?`,
    [...changed.map(([, value]) => value), id, userId],
  );
}

/**
 * UPDATE a partir de um patch. Só as chaves de `columns` (chave do domínio → coluna) entram;
 * `undefined` é ignorado e `null` limpa. Lê a linha atual e só escreve as colunas cujo valor
 * muda; sem diferença (ou sem linha), não executa nada.
 */
export async function applyPatchSql(
  tx: SqlExecutor,
  table: string,
  id: string,
  userId: string,
  patch: Record<string, unknown>,
  columns: Record<string, string>,
): Promise<void> {
  const next: Record<string, SqlParam> = {};
  for (const [key, column] of Object.entries(columns)) {
    const value = patch[key];
    if (value !== undefined) next[column] = value as SqlParam;
  }
  const names = Object.keys(next);
  if (names.length === 0) return;
  const current = await tx.getOptional<Record<string, unknown>>(
    `SELECT ${names.join(', ')} FROM ${table} WHERE id = ? AND user_id = ?`,
    [id, userId],
  );
  if (!current) return;
  await updateChanged(tx, table, id, userId, current, next);
}
