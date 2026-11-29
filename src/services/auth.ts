import { authErrorMessage, normalizeInviteCode } from './auth-rules';
import { supabase } from './supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };

const result = (error: { message: string } | null): AuthResult =>
  error ? { ok: false, message: authErrorMessage(error.message) } : { ok: true };

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return result(error);
}

/** O código vai em `user_metadata.invite_code`; o hook `before_user_created` o valida e consome. */
export async function signUp(email: string, password: string, inviteCode: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { invite_code: normalizeInviteCode(inviteCode) } },
  });
  return result(error);
}

/**
 * Encerra só a sessão deste aparelho. O escopo 'local' remove a sessão guardada antes de qualquer
 * chamada de rede, então funciona offline (o padrão 'global' falha offline e mantém a sessão).
 */
export async function signOut(): Promise<AuthResult> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return result(error);
}
