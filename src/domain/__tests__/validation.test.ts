import { isValid, validateSet, visibleFields, type SetInput } from '@/domain/validation';

const empty: SetInput = { weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null };

describe('validateSet', () => {
  it('exige peso e reps em weight_reps', () => {
    expect(validateSet('weight_reps', empty)).toEqual({ weightKg: 'Obrigatório', reps: 'Obrigatório' });
    expect(isValid(validateSet('weight_reps', { ...empty, weightKg: 80, reps: 8 }))).toBe(true);
  });

  it('exige só reps em bodyweight_reps e aceita peso negativo (assistência)', () => {
    expect(validateSet('bodyweight_reps', empty)).toEqual({ reps: 'Obrigatório' });
    expect(isValid(validateSet('bodyweight_reps', { ...empty, reps: 10, weightKg: -20 }))).toBe(true);
  });

  it('rejeita peso negativo fora de bodyweight_reps', () => {
    expect(validateSet('weight_reps', { ...empty, weightKg: -5, reps: 5 })).toEqual({ weightKg: 'Não pode ser negativo' });
    expect(validateSet('duration', { ...empty, durationS: 60, weightKg: -5 })).toEqual({ weightKg: 'Não pode ser negativo' });
  });

  it('exige duração em duration e distância + duração em distance_duration', () => {
    expect(validateSet('duration', empty)).toEqual({ durationS: 'Obrigatório' });
    expect(validateSet('distance_duration', empty)).toEqual({ distanceM: 'Obrigatório', durationS: 'Obrigatório' });
  });

  it('reps precisa ser inteiro não negativo', () => {
    expect(validateSet('weight_reps', { ...empty, weightKg: 50, reps: 7.5 })).toEqual({ reps: 'Use um número inteiro ≥ 0' });
    expect(validateSet('weight_reps', { ...empty, weightKg: 50, reps: -1 })).toEqual({ reps: 'Use um número inteiro ≥ 0' });
  });

  it('duração e distância não podem ser negativas', () => {
    expect(validateSet('distance_duration', { ...empty, distanceM: -1, durationS: -1 })).toEqual({
      distanceM: 'Não pode ser negativa',
      durationS: 'Não pode ser negativo',
    });
  });

  it('RPE entre 6 e 10 em passos de 0,5', () => {
    const base = { ...empty, weightKg: 50, reps: 5 };
    expect(isValid(validateSet('weight_reps', { ...base, rpe: 8.5 }))).toBe(true);
    expect(validateSet('weight_reps', { ...base, rpe: 5.5 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
    expect(validateSet('weight_reps', { ...base, rpe: 10.5 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
    expect(validateSet('weight_reps', { ...base, rpe: 7.3 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
  });
});

describe('validateSet: casos de borda', () => {
  it('RPE aceita tolerância de ponto flutuante', () => {
    const base = { ...empty, weightKg: 50, reps: 5 };
    expect(isValid(validateSet('weight_reps', { ...base, rpe: 7.5000000001 }))).toBe(true);
    expect(isValid(validateSet('weight_reps', { ...base, rpe: 7.51 }))).toBe(false);
  });

  it('distance_duration: zero de distância ou duração é inválido', () => {
    expect(validateSet('distance_duration', { ...empty, distanceM: 0, durationS: 0 })).toEqual({
      distanceM: 'Deve ser maior que zero',
      durationS: 'Deve ser maior que zero',
    });
    expect(isValid(validateSet('distance_duration', { ...empty, distanceM: 1000, durationS: 300 }))).toBe(true);
  });

  it('valores não finitos são inválidos', () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      expect(validateSet('weight_reps', { ...empty, weightKg: v, reps: v })).toEqual({ weightKg: 'Número inválido', reps: 'Número inválido' });
      expect(validateSet('distance_duration', { ...empty, distanceM: v, durationS: v })).toEqual({ distanceM: 'Número inválido', durationS: 'Número inválido' });
      expect(validateSet('bodyweight_reps', { ...empty, reps: 5, weightKg: v, rpe: v })).toEqual({ weightKg: 'Número inválido', rpe: 'Número inválido' });
    }
  });
});

describe('validateSet: inteiros e limites das colunas', () => {
  it('durationS deve ser inteiro', () => {
    expect(validateSet('duration', { ...empty, durationS: 1.5 })).toEqual({ durationS: 'Use um número inteiro ≥ 0' });
    expect(validateSet('distance_duration', { ...empty, distanceM: 100, durationS: 0.5 })).toEqual({ durationS: 'Use um número inteiro ≥ 0' });
    expect(isValid(validateSet('duration', { ...empty, durationS: 60 }))).toBe(true);
  });

  it('distance_duration: duração 0 continua exigindo > 0', () => {
    expect(validateSet('distance_duration', { ...empty, distanceM: 100, durationS: 0 })).toEqual({ durationS: 'Deve ser maior que zero' });
  });

  it('rejeita valores acima do limite da coluna', () => {
    const high = 'Valor alto demais';
    expect(validateSet('weight_reps', { ...empty, weightKg: 100000, reps: 5 })).toEqual({ weightKg: high });
    expect(validateSet('bodyweight_reps', { ...empty, weightKg: -100000, reps: 5 })).toEqual({ weightKg: high });
    expect(validateSet('weight_reps', { ...empty, weightKg: 99999.99, reps: 100001 })).toEqual({ reps: high });
    expect(validateSet('distance_duration', { ...empty, distanceM: 10000000, durationS: 60 })).toEqual({ distanceM: high });
    expect(validateSet('duration', { ...empty, durationS: 604801 })).toEqual({ durationS: high });
  });

  it('aceita os valores nos limites', () => {
    expect(isValid(validateSet('weight_reps', { ...empty, weightKg: 99999.99, reps: 100000 }))).toBe(true);
    expect(isValid(validateSet('distance_duration', { ...empty, distanceM: 9999999.99, durationS: 604800 }))).toBe(true);
  });
});

describe('visibleFields', () => {
  it('lista os campos exibidos por tipo', () => {
    expect(visibleFields('weight_reps')).toEqual(['weightKg', 'reps']);
    expect(visibleFields('bodyweight_reps')).toEqual(['weightKg', 'reps']);
    expect(visibleFields('duration')).toEqual(['weightKg', 'durationS']);
    expect(visibleFields('distance_duration')).toEqual(['distanceM', 'durationS']);
  });
});
