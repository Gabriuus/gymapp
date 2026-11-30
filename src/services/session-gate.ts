/**
 * Publica estados de sessão, mas permite "segurar": durante um hold, guarda só o último estado e
 * o publica quando o hold termina. Usado na recuperação de senha (spec §15), em que validar o
 * código já cria a sessão antes de a senha nova ser gravada.
 */
export function createSessionGate<S>(publish: (state: S) => void) {
  let holds = 0;
  let pending: { state: S } | null = null;

  return {
    push(state: S) {
      if (holds > 0) pending = { state };
      else publish(state);
    },
    async hold<T>(fn: () => Promise<T>): Promise<T> {
      holds += 1;
      try {
        return await fn();
      } finally {
        holds -= 1;
        if (holds === 0 && pending) {
          const { state } = pending;
          pending = null;
          publish(state);
        }
      }
    },
  };
}
