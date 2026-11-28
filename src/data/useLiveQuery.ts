import { useEffect, useMemo, useState, type DependencyList } from 'react';
import { useData } from './DataContext';
import type { Repos } from './repositories/types';

export interface LiveQueryResult<T> {
  /** Último resultado; `undefined` até a primeira resposta (e depois de `deps` mudar). */
  data: T | undefined;
  error: Error | null;
  /** true enquanto uma consulta está em voo (inclusive recargas, que mantêm `data`). */
  loading: boolean;
}

const initial = <T,>(): LiveQueryResult<T> => ({ data: undefined, error: null, loading: true });

/**
 * Roda `query` sobre os repositórios e a refaz a cada mudança notificada por `repos.subscribe`.
 * - Só a consulta mais recente é aplicada: respostas antigas que chegam depois são descartadas.
 * - Nada é aplicado depois de desmontar; a assinatura é cancelada.
 * - Mudar `deps` limpa `data` e refaz a consulta. `query` deve usar só o que está em `deps`.
 * Para "carregando pela primeira vez", teste `data === undefined` (não `loading`).
 */
export function useLiveQuery<T>(query: (repos: Repos) => Promise<T>, deps: DependencyList): LiveQueryResult<T> {
  const { repos } = useData();
  // Identidade das deps atuais: um objeto novo sempre que `repos` ou alguma dep muda.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const key = useMemo(() => ({}), [repos, ...deps]);
  const [state, setState] = useState<{ key: object; result: LiveQueryResult<T> }>(() => ({ key, result: initial<T>() }));

  useEffect(() => {
    let active = true;
    let latest = 0;
    setState({ key, result: initial<T>() });
    const run = () => {
      const ticket = ++latest;
      setState((prev) => (prev.result.loading ? prev : { key, result: { ...prev.result, loading: true } }));
      // `Promise.resolve().then` faz um `throw` síncrono da consulta virar rejeição (e ir para `error`).
      Promise.resolve()
        .then(() => query(repos))
        .then(
          (data) => {
            if (active && ticket === latest) setState({ key, result: { data, error: null, loading: false } });
          },
          (e: unknown) => {
            if (!active || ticket !== latest) return;
            const error = e instanceof Error ? e : new Error(String(e));
            setState((prev) => ({ key, result: { data: prev.result.data, error, loading: false } }));
          },
        );
    };
    run();
    const off = repos.subscribe(run);
    return () => {
      active = false;
      off();
    };
    // `query` é recriada a cada render; quem chama declara em `deps` tudo o que ela usa.
    // `key` muda exatamente quando `repos` ou `deps` mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Até o efeito das deps novas rodar, o estado ainda é das deps antigas: não expor esse dado.
  return state.key === key ? state.result : initial<T>();
}
