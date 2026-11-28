import type { SqlExecutor, SqlParam } from './types';

/**
 * UPDATE a partir de um patch. Só as chaves de `columns` (chave do domínio → coluna) entram;
 * `undefined` é ignorado e `null` limpa. Sem colunas a atualizar, não executa nada.
 */
export async function applyPatchSql(
  tx: SqlExecutor,
  table: string,
  id: string,
  userId: string,
  patch: Record<string, unknown>,
  columns: Record<string, string>,
): Promise<void> {
  const sets: string[] = [];
  const params: SqlParam[] = [];
  for (const [key, column] of Object.entries(columns)) {
    const value = patch[key];
    if (value === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(value as SqlParam);
  }
  if (sets.length === 0) return;
  await tx.execute(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, [...params, id, userId]);
}
