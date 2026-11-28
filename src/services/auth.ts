import { authErrorMessage } from './auth-rules';
import { supabase } from './supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };

const result = (error: { message: string } | null): AuthResult =>
  error ? { ok: false, message: authErrorMessage(error.message) } : { ok: true };

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return result(error);
}

export async function signUp(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signUp({ email: email.trim(), password });
  return result(error);
}

export async function signOut(): Promise<AuthResult> {
  const { error } = await supabase.auth.signOut();
  return result(error);
}
