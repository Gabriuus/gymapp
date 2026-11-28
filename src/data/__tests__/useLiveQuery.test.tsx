import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useData } from '@/data/DataContext';
import type { Repos } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { TestProviders, testRepos } from '@/testing/render';

const wrapperFor = (repos: Repos) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <TestProviders repos={repos}>{children}</TestProviders>;
  };

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const emptyRoutine = (id: string, name: string, position: number) => ({ id, name, notes: '', position, exercises: [] });

describe('useLiveQuery', () => {
  it('carrega e recarrega depois de uma mutação', async () => {
    const repos = testRepos();
    const { result } = await renderHook(() => useLiveQuery((r) => r.routines.list(), []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await repos.routines.save(emptyRoutine('r1', 'A', 0));
    });
    await waitFor(() => expect(result.current.data?.map((r) => r.name)).toEqual(['A']));
    expect(result.current.error).toBeNull();
  });

  it('descarta respostas antigas que chegam fora de ordem', async () => {
    const repos = testRepos();
    const calls: Deferred<string>[] = [];
    const query = () => {
      const d = deferred<string>();
      calls.push(d);
      return d.promise;
    };
    const { result } = await renderHook(() => useLiveQuery(query, []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => {
      await repos.profile.update({ displayName: 'x' });
    });
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => {
      calls[1].resolve('nova');
    });
    await waitFor(() => expect(result.current.data).toBe('nova'));
    await act(async () => {
      calls[0].resolve('velha');
    });
    expect(result.current.data).toBe('nova');
  });

  it('expõe o erro e mantém o último dado', async () => {
    const repos = testRepos();
    let fail = false;
    const query = async () => {
      if (fail) throw new Error('falhou');
      return 1;
    };
    const { result } = await renderHook(() => useLiveQuery(query, []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(result.current.data).toBe(1));
    fail = true;
    await act(async () => {
      await repos.profile.update({ displayName: 'x' });
    });
    await waitFor(() => expect(result.current.error?.message).toBe('falhou'));
    expect(result.current.data).toBe(1);
  });

  it('refaz a consulta quando as dependências mudam', async () => {
    const repos = testRepos();
    await repos.routines.save(emptyRoutine('r1', 'A', 0));
    await repos.routines.save(emptyRoutine('r2', 'B', 1));
    const { result, rerender } = await renderHook(
      ({ id }: { id: string }) => useLiveQuery((r) => r.routines.get(id), [id]),
      { wrapper: wrapperFor(repos), initialProps: { id: 'r1' } },
    );
    await waitFor(() => expect(result.current.data?.name).toBe('A'));
    await rerender({ id: 'r2' });
    await waitFor(() => expect(result.current.data?.name).toBe('B'));
  });

  it('no primeiro render depois de mudar as dependências, data volta ao inicial', async () => {
    const repos = testRepos();
    await repos.routines.save(emptyRoutine('r1', 'A', 0));
    await repos.routines.save(emptyRoutine('r2', 'B', 1));
    const seen: { id: string; name: string | undefined; loading: boolean }[] = [];
    const { result, rerender } = await renderHook(
      ({ id }: { id: string }) => {
        const r = useLiveQuery((rs) => rs.routines.get(id), [id]);
        seen.push({ id, name: r.data?.name, loading: r.loading });
        return r;
      },
      { wrapper: wrapperFor(repos), initialProps: { id: 'r1' } },
    );
    await waitFor(() => expect(result.current.data?.name).toBe('A'));
    const before = seen.length;
    await rerender({ id: 'r2' });
    expect(seen[before]).toEqual({ id: 'r2', name: undefined, loading: true });
    expect(seen.slice(before).some((s) => s.name === 'A')).toBe(false);
    await waitFor(() => expect(result.current.data?.name).toBe('B'));
  });

  it('erro lançado de forma síncrona pela consulta vai para error', async () => {
    const repos = testRepos();
    const query = (): Promise<number> => {
      throw new Error('síncrono');
    };
    const { result } = await renderHook(() => useLiveQuery(query, []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(result.current.error?.message).toBe('síncrono'));
    expect(result.current.data).toBeUndefined();
    expect(result.current.loading).toBe(false);
  });

  it('cancela a assinatura ao desmontar', async () => {
    const repos = testRepos();
    const off = jest.fn();
    const subscribe = jest.fn((listener: () => void) => {
      const inner = repos.subscribe(listener);
      return () => {
        off();
        inner();
      };
    });
    const spied: Repos = { ...repos, subscribe };
    const { unmount } = await renderHook(() => useLiveQuery((r) => r.routines.list(), []), { wrapper: wrapperFor(spied) });
    await waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    await unmount();
    expect(off).toHaveBeenCalledTimes(1);
  });
});

describe('useData', () => {
  it('lança fora do provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(async () => {
      await renderHook(() => useData());
    }).rejects.toThrow('useData fora de DataProvider');
    spy.mockRestore();
  });
});
