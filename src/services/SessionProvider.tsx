import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { HoldSession } from './auth';
import { loadLastUser, saveLastUser } from './last-user';
import { createSessionGate } from './session-gate';
import { rememberedUser, resolveAuthUser, type LastUser } from './session-state';
import { supabase } from './supabase';

interface SessionState {
  user: LastUser | null;
  /** Sessão expirada e sem rede: o app segue com o último usuário até o token renovar. */
  offline: boolean;
  loading: boolean;
}

interface SessionValue extends SessionState {
  /** Segura as mudanças de sessão até `fn` terminar (troca de senha por código, spec §15). */
  holdSession: HoldSession;
}

const SessionContext = createContext<SessionValue>({ user: null, offline: false, loading: true, holdSession: (fn) => fn() });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ user: null, offline: false, loading: true });
  const gate = useRef(createSessionGate<SessionState>(setState)).current;

  useEffect(() => {
    let active = true;
    let lastUser: LastUser | null = null;
    let isRetryable = false;

    const apply = (session: Parameters<typeof resolveAuthUser>[0]['session'], event?: string) => {
      const remembered = rememberedUser(session);
      if (remembered && event !== 'SIGNED_OUT') {
        lastUser = remembered;
        saveLastUser(remembered).catch((e) => console.warn('[auth] falha ao guardar o último usuário', e));
      }
      const resolved = resolveAuthUser({ session, isRetryable, lastUser, event });
      if (!active) return;
      gate.push({
        user: resolved ? { id: resolved.id, email: resolved.email } : null,
        offline: resolved?.offline ?? false,
        loading: false,
      });
    };

    // Eventos só são aplicados depois do estado inicial, que traz o lastUser e se o erro do
    // getSession foi de rede. Assim o INITIAL_SESSION nulo (token expirado e offline) passa pelo
    // mesmo resolvedor e não derruba o fallback offline.
    const ready = Promise.all([supabase.auth.getSession(), loadLastUser()]).then(
      ([{ data, error }, stored]) => {
        lastUser = stored;
        isRetryable = !data.session && !!error && isAuthRetryableFetchError(error);
        apply(data.session);
      },
      (e) => {
        console.warn('[auth] falha ao ler a sessão', e);
        if (active) gate.push({ user: null, offline: false, loading: false });
      },
    );

    // O callback não pode ser async (o Supabase o aguarda segurando o lock de auth).
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      void ready.then(() => {
        // Sessão nova (rede de volta): a falha de rede inicial deixa de valer.
        if (session) isRetryable = false;
        apply(session, event);
      });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <SessionContext.Provider value={{ ...state, holdSession: gate.hold }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
