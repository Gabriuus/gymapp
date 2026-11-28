import { normalizeSearch } from '@/domain/text';

describe('normalizeSearch', () => {
  it('remove acentos, caixa e espaços das pontas', () => {
    expect(normalizeSearch('  Elevação ')).toBe('elevacao');
    expect(normalizeSearch('SUPINO Reto')).toBe('supino reto');
  });
});
