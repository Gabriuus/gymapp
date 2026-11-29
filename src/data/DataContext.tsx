import { createContext, useContext, type ReactNode } from 'react';
import type { SignOutResult } from './powersync/synced-data';
import type { SyncLabel } from './powersync/sync-label';
import type { Repos } from './repositories/types';

/**
 * Contexto lido pelas telas. Fica separado do `DataProvider` (que abre o PowerSync) para que os
 * testes montem as telas com repositórios em memória. Os imports acima são só de tipo.
 */
export interface DataState {
  repos: Repos;
  syncLabel: SyncLabel;
  /** Última mensagem de erro do sync (download/upload), ou null. */
  syncError: string | null;
  /** Ver `SyncedData.signOutAndClear`: sem `force`, devolve `pending` se há alterações não enviadas. */
  signOutAndClear: (opts?: { force?: boolean }) => Promise<SignOutResult>;
  /** Dados de outra pessoa (área do aluno): as telas escondem as ações de edição. */
  readOnly?: boolean;
}

export const DataContext = createContext<DataState | null>(null);

export function DataContextProvider({ value, children }: { value: DataState; children: ReactNode }) {
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData fora de DataProvider');
  return value;
}
