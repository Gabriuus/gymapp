import { authErrorMessage, normalizeInviteCode, validateCredentials, validateInviteCode } from '@/services/auth-rules';

describe('validateCredentials', () => {
  it('aceita credenciais válidas', () => {
    expect(validateCredentials('ana@exemplo.com', 'segredo1')).toEqual({});
  });
  it('rejeita email e senha inválidos', () => {
    expect(validateCredentials('ana', '123')).toEqual({ email: 'Email inválido', password: 'A senha precisa de ao menos 6 caracteres' });
    expect(validateCredentials('  ', 'segredo1')).toEqual({ email: 'Email inválido' });
  });
});

describe('authErrorMessage', () => {
  it('traduz erros conhecidos', () => {
    expect(authErrorMessage('Invalid login credentials')).toBe('Email ou senha incorretos');
    expect(authErrorMessage('User already registered')).toBe('Já existe uma conta com esse email');
    expect(authErrorMessage('Email not confirmed')).toBe('Confirme seu email antes de entrar');
    expect(authErrorMessage('qualquer outra coisa')).toBe('Não foi possível concluir: qualquer outra coisa');
    expect(authErrorMessage('')).toBe('Não foi possível concluir. Tente novamente.');
    expect(authErrorMessage('Email address "usuario@example.com" is invalid')).toBe('O Supabase recusou esse email. Use um endereço real.');
    expect(authErrorMessage('Error sending confirmation email')).toBe('Não foi possível enviar o email de confirmação. Use um email real ou desative "Confirm email" no Supabase.');
    expect(authErrorMessage('email rate limit exceeded')).toBe('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.');
  });
});

describe('convite', () => {
  it('normaliza e valida', () => {
    expect(normalizeInviteCode('  ab12-cd34 ')).toBe('AB12-CD34');
    expect(validateInviteCode('ab12-cd34')).toBeNull();
    expect(validateInviteCode('')).toBe('Informe um código de convite válido (ex.: AB12-CD34)');
    expect(validateInviteCode('AB12CD34')).toBe('Informe um código de convite válido (ex.: AB12-CD34)');
  });

  it('traduz a recusa do hook', () => {
    expect(authErrorMessage('Convite inválido ou expirado')).toBe('Convite inválido, já usado ou expirado');
  });
});
