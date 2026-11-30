import { authErrorMessage, normalizeInviteCode, normalizeOtp, validateCredentials, validateInviteCode, validateNewPassword, validateOtp } from '@/services/auth-rules';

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

describe('código e nova senha', () => {
  it('normaliza e valida o código', () => {
    expect(normalizeOtp(' 123 456 ')).toBe('123456');
    expect(validateOtp('123456')).toBeNull();
    expect(validateOtp('12345678')).toBeNull();
    expect(validateOtp('12345')).toBe('Informe o código de 6 dígitos do email');
    expect(validateOtp('12a456')).toBe('Informe o código de 6 dígitos do email');
  });

  it('valida a nova senha e a confirmação', () => {
    expect(validateNewPassword('segredo1', 'segredo1')).toBeNull();
    expect(validateNewPassword('123', '123')).toBe('A senha precisa de ao menos 6 caracteres');
    expect(validateNewPassword('segredo1', 'segredo2')).toBe('As senhas não conferem');
  });

  it('traduz os erros de código e de senha', () => {
    expect(authErrorMessage('Token has expired or is invalid')).toBe('Código inválido ou expirado');
    expect(authErrorMessage('New password should be different from the old password.')).toBe('A nova senha precisa ser diferente da atual');
    expect(authErrorMessage('For security purposes, you can only request this after 37 seconds.')).toBe('Espere 37 segundos para pedir outro código');
  });
});
