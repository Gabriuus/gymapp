import { authErrorMessage, validateCredentials } from '@/services/auth-rules';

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
    expect(authErrorMessage('qualquer outra coisa')).toBe('Não foi possível concluir. Tente novamente.');
  });
});
