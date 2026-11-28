export type SqlParam = string | number | null;

export interface SqlExecutor {
  execute(sql: string, params?: SqlParam[]): Promise<void>;
  getAll<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  getOptional<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
}

/** Banco SQLite visto pelo adaptador. Produção: PowerSync. Testes: node:sqlite. */
export interface SqlDb extends SqlExecutor {
  /** Executa `fn` numa transação de escrita; rollback se `fn` rejeitar. */
  writeTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  /** Chama `listener` (assincronamente) após escritas confirmadas. Devolve o cancelamento. */
  onChange(listener: () => void): () => void;
}
