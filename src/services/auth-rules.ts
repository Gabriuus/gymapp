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
  'Convite inválido ou expirado': 'Convite inválido, já usado ou expirado',
  'Invalid login credentials': 'Email ou senha incorretos',
  'User already registered': 'Já existe uma conta com esse email',
  'Email not confirmed': 'Confirme seu email antes de entrar',
};

export function authErrorMessage(message: string): string {
  const known = MESSAGES[message];
  if (known) return known;
  if (/^Email address .* is invalid$/i.test(message)) return 'O Supabase recusou esse email. Use um endereço real.';
  if (/sending confirmation email/i.test(message)) return 'Não foi possível enviar o email de confirmação. Use um email real ou desative "Confirm email" no Supabase.';
  if (/rate limit/i.test(message)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  // Mostra o motivo original: sem ele, falhas novas viram uma mensagem genérica impossível de diagnosticar.
  return message.trim() ? `Não foi possível concluir: ${message.trim()}` : 'Não foi possível concluir. Tente novamente.';
}

const INVITE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

export function validateInviteCode(code: string): string | null {
  return INVITE.test(normalizeInviteCode(code)) ? null : 'Informe um código de convite válido (ex.: AB12-CD34)';
}
