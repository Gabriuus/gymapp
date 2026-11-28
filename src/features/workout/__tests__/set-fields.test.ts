import {
  FIELD_NAMES, fieldKind, fieldLabel, formatFieldValue, formatSetValues, nextSetType, parseFieldInput, setBadges,
} from '@/features/workout/set-fields';

describe('parseFieldInput', () => {
  it('aceita vírgula ou ponto e trata vazio como null', () => {
    expect(parseFieldInput('weightKg', '82,5', 'metric')).toEqual({ ok: true, value: 82.5 });
    expect(parseFieldInput('weightKg', '82.5', 'metric')).toEqual({ ok: true, value: 82.5 });
    expect(parseFieldInput('weightKg', '82,', 'metric')).toEqual({ ok: true, value: 82 });
    expect(parseFieldInput('weightKg', ',5', 'metric')).toEqual({ ok: true, value: 0.5 });
    expect(parseFieldInput('weightKg', '  ', 'metric')).toEqual({ ok: true, value: null });
    expect(parseFieldInput('weightKg', '-20', 'metric')).toEqual({ ok: true, value: -20 });
  });

  it('rejeita texto e separador de milhar', () => {
    expect(parseFieldInput('weightKg', 'abc', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
    expect(parseFieldInput('weightKg', '1.000,5', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
    expect(parseFieldInput('reps', '-', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
  });

  it('converte para as unidades armazenadas', () => {
    expect(parseFieldInput('weightKg', '100', 'imperial')).toEqual({ ok: true, value: 45.359 });
    expect(parseFieldInput('distanceM', '5,2', 'metric')).toEqual({ ok: true, value: 5200 });
    expect(parseFieldInput('distanceM', '1', 'imperial')).toEqual({ ok: true, value: 1609.34 });
    expect(parseFieldInput('reps', '8', 'metric')).toEqual({ ok: true, value: 8 });
    expect(parseFieldInput('reps', '8,5', 'metric')).toEqual({ ok: true, value: 8.5 });
    expect(parseFieldInput('rpe', '8,5', 'metric')).toEqual({ ok: true, value: 8.5 });
  });

  it('lê tempo em segundos, m:ss ou h:mm:ss', () => {
    expect(parseFieldInput('durationS', '90', 'metric')).toEqual({ ok: true, value: 90 });
    expect(parseFieldInput('durationS', '1:30', 'metric')).toEqual({ ok: true, value: 90 });
    expect(parseFieldInput('durationS', '1:02:03', 'metric')).toEqual({ ok: true, value: 3723 });
    expect(parseFieldInput('durationS', '1:75', 'metric')).toEqual({ ok: false, error: 'Use segundos ou m:ss' });
    expect(parseFieldInput('durationS', '1,5', 'metric')).toEqual({ ok: false, error: 'Use segundos ou m:ss' });
  });
});

describe('formatFieldValue', () => {
  it('formata na unidade do perfil, com vírgula e sem milhar', () => {
    expect(formatFieldValue('weightKg', 82.5, 'metric')).toBe('82,5');
    expect(formatFieldValue('weightKg', 1250, 'metric')).toBe('1250');
    expect(formatFieldValue('weightKg', 45.359, 'imperial')).toBe('100');
    expect(formatFieldValue('weightKg', null, 'metric')).toBe('');
    expect(formatFieldValue('reps', 10, 'metric')).toBe('10');
    expect(formatFieldValue('durationS', 90, 'metric')).toBe('1:30');
    expect(formatFieldValue('distanceM', 5200, 'metric')).toBe('5,2');
    expect(formatFieldValue('rpe', 8, 'metric')).toBe('8');
  });

  it('ida e volta preserva o valor', () => {
    for (const [field, value] of [['weightKg', 82.5], ['reps', 12], ['durationS', 75], ['distanceM', 5200], ['rpe', 9.5]] as const) {
      const text = formatFieldValue(field, value, 'metric');
      expect(parseFieldInput(field, text, 'metric')).toEqual({ ok: true, value });
    }
  });
});

describe('rótulos', () => {
  it('cabeçalho das colunas por tipo e unidade', () => {
    expect(fieldLabel('weightKg', 'weight_reps', 'metric')).toBe('kg');
    expect(fieldLabel('weightKg', 'weight_reps', 'imperial')).toBe('lb');
    expect(fieldLabel('weightKg', 'bodyweight_reps', 'metric')).toBe('+kg');
    expect(fieldLabel('reps', 'weight_reps', 'metric')).toBe('Reps');
    expect(fieldLabel('durationS', 'duration', 'metric')).toBe('Tempo');
    expect(fieldLabel('distanceM', 'distance_duration', 'metric')).toBe('km');
    expect(fieldLabel('distanceM', 'distance_duration', 'imperial')).toBe('mi');
    expect(FIELD_NAMES.weightKg).toBe('Peso');
    expect(fieldKind('reps')).toBe('integer');
    expect(fieldKind('durationS')).toBe('time');
    expect(fieldKind('weightKg')).toBe('decimal');
  });
});

describe('tipos de série', () => {
  it('cicla normal → aquecimento → drop → falha → normal', () => {
    expect(nextSetType('normal')).toBe('warmup');
    expect(nextSetType('warmup')).toBe('drop');
    expect(nextSetType('drop')).toBe('failure');
    expect(nextSetType('failure')).toBe('normal');
  });

  it('numera só as normais', () => {
    expect(setBadges(['warmup', 'normal', 'normal', 'drop', 'failure', 'normal'])).toEqual(['A', '1', '2', 'D', 'F', '3']);
  });
});

describe('formatSetValues ("Anterior")', () => {
  const v = (weightKg: number | null, reps: number | null, durationS: number | null = null, distanceM: number | null = null) => ({ weightKg, reps, durationS, distanceM });

  it('por tracking_type', () => {
    expect(formatSetValues('weight_reps', v(80, 8), 'metric')).toBe('80 kg × 8');
    expect(formatSetValues('weight_reps', v(45.359, 8), 'imperial')).toBe('100 lb × 8');
    expect(formatSetValues('bodyweight_reps', v(null, 12), 'metric')).toBe('12 reps');
    expect(formatSetValues('bodyweight_reps', v(0, 12), 'metric')).toBe('12 reps');
    expect(formatSetValues('bodyweight_reps', v(10, 8), 'metric')).toBe('+10 kg × 8');
    expect(formatSetValues('bodyweight_reps', v(-20, 5), 'metric')).toBe('-20 kg × 5');
    expect(formatSetValues('duration', v(null, null, 60), 'metric')).toBe('1:00');
    expect(formatSetValues('duration', v(10, null, 60), 'metric')).toBe('10 kg · 1:00');
    expect(formatSetValues('distance_duration', v(null, null, 1500, 5000), 'metric')).toBe('5 km · 25:00');
  });

  it('sem valor mostra travessão', () => {
    expect(formatSetValues('weight_reps', null, 'metric')).toBe('—');
    expect(formatSetValues('weight_reps', v(80, null), 'metric')).toBe('—');
  });
});
