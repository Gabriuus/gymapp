import { formatRepsRange, parseRepsRange } from '@/features/routines/reps-range';

describe('faixa de repetições', () => {
  it('interpreta número, faixa e vazio', () => {
    expect(parseRepsRange('')).toEqual({ min: null, max: null });
    expect(parseRepsRange(' 10 ')).toEqual({ min: 10, max: null });
    expect(parseRepsRange('8-12')).toEqual({ min: 8, max: 12 });
    expect(parseRepsRange('8 - 12')).toEqual({ min: 8, max: 12 });
    expect(parseRepsRange('8–12')).toEqual({ min: 8, max: 12 });
  });

  it('faixa invertida ou igual vira só o mínimo; texto inválido é null', () => {
    expect(parseRepsRange('12-8')).toEqual({ min: 8, max: 12 });
    expect(parseRepsRange('8-8')).toEqual({ min: 8, max: null });
    expect(parseRepsRange('abc')).toBeNull();
    expect(parseRepsRange('8-')).toBeNull();
  });

  it('formata', () => {
    expect(formatRepsRange(8, 12)).toBe('8-12');
    expect(formatRepsRange(10, null)).toBe('10');
    expect(formatRepsRange(null, null)).toBe('');
  });
});
