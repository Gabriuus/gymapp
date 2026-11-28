import { parseLastUser, rememberedUser, resolveAuthUser, type LastUser } from '@/services/session-state';

const session = (id = 'u1', email: string | null = 'ana@exemplo.com') => ({ user: { id, email } });
const last: LastUser = { id: 'u0', email: 'antigo@exemplo.com' };

describe('resolveAuthUser', () => {
  it('com sessão, usa o usuário da sessão, online', () => {
    expect(resolveAuthUser({ session: session(), isRetryable: false, lastUser: null })).toEqual({ id: 'u1', email: 'ana@exemplo.com', offline: false });
  });

  it('com sessão, ignora lastUser e erro retentável', () => {
    expect(resolveAuthUser({ session: session(), isRetryable: true, lastUser: last, event: 'TOKEN_REFRESHED' })).toEqual({ id: 'u1', email: 'ana@exemplo.com', offline: false });
  });

  it('sessão sem email vira email vazio', () => {
    expect(resolveAuthUser({ session: session('u1', null), isRetryable: false, lastUser: null })).toEqual({ id: 'u1', email: '', offline: false });
  });

  it('sem sessão, erro retentável e lastUser: lastUser offline', () => {
    expect(resolveAuthUser({ session: null, isRetryable: true, lastUser: last })).toEqual({ ...last, offline: true });
  });

  it('INITIAL_SESSION nulo não derruba o fallback offline', () => {
    expect(resolveAuthUser({ session: null, isRetryable: true, lastUser: last, event: 'INITIAL_SESSION' })).toEqual({ ...last, offline: true });
  });

  it('sem sessão, erro retentável e sem lastUser: null', () => {
    expect(resolveAuthUser({ session: null, isRetryable: true, lastUser: null })).toBeNull();
    expect(resolveAuthUser({ session: null, isRetryable: true, lastUser: null, event: 'INITIAL_SESSION' })).toBeNull();
  });

  it('sem sessão e sem erro retentável: null, mesmo com lastUser', () => {
    expect(resolveAuthUser({ session: null, isRetryable: false, lastUser: last })).toBeNull();
    expect(resolveAuthUser({ session: null, isRetryable: false, lastUser: last, event: 'INITIAL_SESSION' })).toBeNull();
  });

  it('SIGNED_OUT explícito: null, mesmo com lastUser e erro retentável', () => {
    expect(resolveAuthUser({ session: null, isRetryable: true, lastUser: last, event: 'SIGNED_OUT' })).toBeNull();
    expect(resolveAuthUser({ session: session(), isRetryable: false, lastUser: last, event: 'SIGNED_OUT' })).toBeNull();
  });
});

describe('rememberedUser', () => {
  it('extrai { id, email } de uma sessão com usuário', () => {
    expect(rememberedUser(session())).toEqual({ id: 'u1', email: 'ana@exemplo.com' });
    expect(rememberedUser(session('u2', null))).toEqual({ id: 'u2', email: '' });
  });
  it('sem sessão: null', () => {
    expect(rememberedUser(null)).toBeNull();
  });
});

describe('parseLastUser', () => {
  it('lê o JSON salvo', () => {
    expect(parseLastUser(JSON.stringify(last))).toEqual(last);
  });
  it('ignora vazio, JSON inválido e formato errado', () => {
    expect(parseLastUser(null)).toBeNull();
    expect(parseLastUser('{')).toBeNull();
    expect(parseLastUser('"x"')).toBeNull();
    expect(parseLastUser(JSON.stringify({ id: 1, email: 'a' }))).toBeNull();
    expect(parseLastUser(JSON.stringify({ id: '', email: 'a' }))).toBeNull();
  });
});
