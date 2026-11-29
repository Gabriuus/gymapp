import { baseUrl, withBase } from '@/services/base-url';

describe('caminho-base da web', () => {
  it('lê o baseUrl da configuração e tira a barra final', () => {
    expect(baseUrl({ experiments: { baseUrl: '/gymapp/' } })).toBe('/gymapp');
    expect(baseUrl({ experiments: {} })).toBe('');
    expect(baseUrl(null)).toBe('');
  });

  it('prefixa caminhos', () => {
    expect(withBase('/@powersync/worker/x.js', '/gymapp')).toBe('/gymapp/@powersync/worker/x.js');
    expect(withBase('/sign-in', '')).toBe('/sign-in');
  });
});
