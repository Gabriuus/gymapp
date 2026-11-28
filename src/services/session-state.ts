/** Último usuário logado no aparelho, guardado para abrir o app offline com o token expirado. */
export interface LastUser {
  id: string;
  email: string;
}

export interface AuthUser extends LastUser {
  /** true quando a sessão não pôde ser renovada por falta de rede e o app segue com o último usuário. */
  offline: boolean;
}

/** O que o resolvedor usa de uma `Session` do Supabase. */
export interface SessionLike {
  user: { id: string; email?: string | null };
}

export interface AuthInput {
  session: SessionLike | null;
  /** O erro do `getSession()` é de rede (`isAuthRetryableFetchError`): a sessão guardada continua lá. */
  isRetryable: boolean;
  lastUser: LastUser | null;
  /** Evento do `onAuthStateChange`; ausente no resultado do `getSession()` inicial. */
  event?: string;
}

/**
 * Decide quem está logado. Sessão presente vence; sem sessão, o último usuário só vale quando a
 * falha foi de rede (token expirado e offline). Um `SIGNED_OUT` explícito sempre desloga.
 */
export function resolveAuthUser({ session, isRetryable, lastUser, event }: AuthInput): AuthUser | null {
  if (event === 'SIGNED_OUT') return null;
  if (session) return { id: session.user.id, email: session.user.email ?? '', offline: false };
  if (isRetryable && lastUser) return { ...lastUser, offline: true };
  return null;
}

/** O que guardar como último usuário a partir de uma sessão (null: nada a guardar). */
export function rememberedUser(session: SessionLike | null): LastUser | null {
  return session ? { id: session.user.id, email: session.user.email ?? '' } : null;
}

/** Lê o valor guardado; qualquer coisa fora do formato vira null. */
export function parseLastUser(raw: string | null): LastUser | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { id, email } = value as Record<string, unknown>;
    return typeof id === 'string' && id && typeof email === 'string' ? { id, email } : null;
  } catch {
    return null;
  }
}
