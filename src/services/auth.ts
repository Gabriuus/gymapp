import { authErrorMessage, normalizeInviteCode, normalizeOtp } from './auth-rules';
import { supabase } from './supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };
export type SignInResult = { ok: true } | { ok: false; message: string; unconfirmed?: boolean };
export type SignUpResult = { ok: true; needsConfirmation: boolean } | { ok: false; message: string };
/** Segura as mudanças de sessão até `fn` terminar (SessionProvider.holdSession). */
export type HoldSession = <T>(fn: () => Promise<T>) => Promise<T>;

const result = (error: { message: string } | null): AuthResult =>
  error ? { ok: false, message: authErrorMessage(error.message) } : { ok: true };

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error?.message === 'Email not confirmed') return { ok: false, message: authErrorMessage(error.message), unconfirmed: true };
  return result(error);
}

/** O código vai em `user_metadata.invite_code`; o hook `before_user_created` o valida e consome. */
export async function signUp(email: string, password: string, inviteCode: string): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { invite_code: normalizeInviteCode(inviteCode) } },
  });
  if (error) return { ok: false, message: authErrorMessage(error.message) };
  // Com "Confirm email" ligado, o usuário é criado sem sessão e recebe o código por email.
  return { ok: true, needsConfirmation: !data.session };
}

/** Confirma a conta com o código do email; a sessão criada leva para dentro do app. */
export async function confirmSignUp(email: string, code: string): Promise<AuthResult> {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: normalizeOtp(code), type: 'email' });
  return result(error);
}

export async function resendSignUpCode(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resend({ email: email.trim(), type: 'signup' });
  return result(error);
}

/** Envia o código de recuperação. Não revela se o email tem conta (o Supabase responde igual). */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  return result(error);
}

/**
 * Valida o código e grava a nova senha. Validar o código já cria a sessão; o `hold` impede a
 * navegação de trocar de tela antes de a senha ser gravada. Se gravar falhar, a sessão é encerrada.
 */
export async function resetPassword(email: string, code: string, password: string, hold: HoldSession): Promise<AuthResult> {
  return hold(async (): Promise<AuthResult> => {
    const verified = await supabase.auth.verifyOtp({ email: email.trim(), token: normalizeOtp(code), type: 'recovery' });
    if (verified.error) return result(verified.error);
    const updated = await supabase.auth.updateUser({ password });
    if (updated.error) {
      await supabase.auth.signOut({ scope: 'local' });
      return result(updated.error);
    }
    return { ok: true };
  });
}

export async function changePassword(password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.updateUser({ password });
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
