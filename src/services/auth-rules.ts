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
  'Token has expired or is invalid': 'Código inválido ou expirado',
  'New password should be different from the old password.': 'A nova senha precisa ser diferente da atual',
};

export function authErrorMessage(message: string): string {
  const known = MESSAGES[message];
  if (known) return known;
  if (/^Email address .* is invalid$/i.test(message)) return 'O Supabase recusou esse email. Use um endereço real.';
  if (/sending confirmation email/i.test(message)) return 'Não foi possível enviar o email de confirmação. Use um email real ou desative "Confirm email" no Supabase.';
  const wait = /only request this after (\d+) seconds/i.exec(message);
  if (wait) return `Espere ${wait[1]} segundos para pedir outro código`;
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

/** O Supabase gera códigos de 6 a 10 dígitos (configurável no painel). */
export function normalizeOtp(code: string): string {
  return code.replace(/\s+/g, '');
}

export function validateOtp(code: string): string | null {
  return /^\d{6,10}$/.test(normalizeOtp(code)) ? null : 'Informe o código de 6 dígitos do email';
}

export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < 6) return 'A senha precisa de ao menos 6 caracteres';
  if (password !== confirmation) return 'As senhas não conferem';
  return null;
}
