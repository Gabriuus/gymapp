import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { DataContextProvider, type DataState } from '@/data/DataContext';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import type { Repos } from '@/data/repositories/types';
import type { OnlineApi } from '@/services/online-api';
import { OnlineApiContext } from '@/services/OnlineApiContext';
import { RestNotifierContext } from '@/services/rest-notifier/RestNotifierContext';
import { noopRestNotifier, type RestNotifier } from '@/services/rest-notifier/types';
import { createFakeOnlineApi } from './fake-online-api';

/** Repositórios em memória com o catálogo de teste (supino, barra fixa, prancha). */
export function testRepos(opts: { now?: () => Date } = {}): Repos {
  return createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, now: opts.now });
}

export function testDataState(repos: Repos, opts: { readOnly?: boolean } = {}): DataState {
  return { repos, syncLabel: 'sincronizado', syncError: null, signOutAndClear: async () => ({ status: 'done' }), readOnly: opts.readOnly };
}

export interface TestProvidersProps {
  repos: Repos;
  notifier?: RestNotifier;
  online?: OnlineApi;
  readOnly?: boolean;
  children: ReactNode;
}

export function TestProviders({ repos, notifier = noopRestNotifier, online, readOnly, children }: TestProvidersProps) {
  return (
    <DataContextProvider value={testDataState(repos, { readOnly })}>
      <RestNotifierContext.Provider value={notifier}>
        <OnlineApiContext.Provider value={online ?? createFakeOnlineApi()}>{children}</OnlineApiContext.Provider>
      </RestNotifierContext.Provider>
    </DataContextProvider>
  );
}

/** Renderiza `ui` com os repositórios (em memória por padrão) no mesmo contexto que `useData()` lê. */
export async function renderWithData(ui: ReactElement, opts: { repos?: Repos; notifier?: RestNotifier; online?: OnlineApi; readOnly?: boolean } = {}) {
  const repos = opts.repos ?? testRepos();
  const online = opts.online ?? createFakeOnlineApi();
  const view = await render(<TestProviders repos={repos} notifier={opts.notifier} online={online} readOnly={opts.readOnly}>{ui}</TestProviders>);
  return { ...view, repos, online };
}
