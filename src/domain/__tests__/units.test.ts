import { formatDistance, formatDuration, formatNumber, formatWeight, fromDisplayWeight, toDisplayWeight } from '@/domain/units';

describe('units', () => {
  it('converte kg para exibição', () => {
    expect(toDisplayWeight(82.5, 'metric')).toBe(82.5);
    expect(toDisplayWeight(100, 'imperial')).toBe(220.5);
  });

  it('converte entrada de volta para kg', () => {
    expect(fromDisplayWeight(82.5, 'metric')).toBe(82.5);
    expect(fromDisplayWeight(220.5, 'imperial')).toBeCloseTo(100.02, 2);
  });

  it('formata números em pt-BR', () => {
    expect(formatNumber(4820)).toBe('4.820');
    expect(formatNumber(82.5)).toBe('82,5');
  });

  it('formata peso com unidade', () => {
    expect(formatWeight(82.5, 'metric')).toBe('82,5 kg');
    expect(formatWeight(100, 'imperial')).toBe('220,5 lb');
    expect(formatWeight(21.25, 'metric')).toBe('21,25 kg');
    expect(formatWeight(21.256, 'metric')).toBe('21,26 kg');
  });

  it('toDisplayWeight métrico arredonda a 2 casas', () => {
    expect(toDisplayWeight(21.25, 'metric')).toBe(21.25);
    expect(toDisplayWeight(21.256, 'metric')).toBe(21.26);
  });

  it('formata duração', () => {
    expect(formatDuration(84)).toBe('1:24');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(59.6)).toBe('1:00');
  });

  it('formata distância', () => {
    expect(formatDistance(800, 'metric')).toBe('800 m');
    expect(formatDistance(5250, 'metric')).toBe('5,25 km');
    expect(formatDistance(5000, 'imperial')).toBe('3,11 mi');
    expect(formatDistance(999.6, 'metric')).toBe('1 km');
    expect(formatDistance(999.4, 'metric')).toBe('999 m');
    expect(formatDistance(1000, 'metric')).toBe('1 km');
  });

  it('entradas não finitas viram traço', () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      expect(formatDuration(v)).toBe('—');
      expect(formatWeight(v, 'metric')).toBe('—');
      expect(formatDistance(v, 'metric')).toBe('—');
      expect(formatDistance(v, 'imperial')).toBe('—');
      expect(formatNumber(v)).toBe('—');
    }
  });
});
