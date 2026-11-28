export interface CredentialErrors {
  email?: string;
  password?: string;
}

export function validateCredentials(email: string, password: string): CredentialErrors {
  const errors: CredentialErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Email inválido';
  if (password.length < 6) errors.password = 'A senha precisa de ao menos 6 caracteres';
  return errors;
}

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Email ou senha incorretos',
  'User already registered': 'Já existe uma conta com esse email',
  'Email not confirmed': 'Confirme seu email antes de entrar',
};

export function authErrorMessage(message: string): string {
  return MESSAGES[message] ?? 'Não foi possível concluir. Tente novamente.';
}
