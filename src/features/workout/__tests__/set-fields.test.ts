import type { SetField } from '@/domain/validation';
import {
  FIELD_NAMES, fieldKind, fieldLabel, formatFieldValue, formatSetValues, nextSetType, parseFieldInput, setBadges, commitFieldInput,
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

describe('commitFieldInput (sem deriva de unidade)', () => {
  const UNITS = ['metric', 'imperial'] as const;
  const CASES: [SetField, number[]][] = [
    ['weightKg', [80, 82.555, 101.3, 45.359, 0.5, -20, 1250, 82.5, 100, 2.267, 60.001]],
    ['reps', [0, 1, 8, 12, 100]],
    ['durationS', [0, 30, 75, 75.4, 3723, 59.6]],
    ['distanceM', [5234, 5200, 1609.34, 1000, 42195, 0.5, 123.456]],
    ['rpe', [6, 7.5, 8.25, 9.5, 10]],
  ];

  it('texto não editado (ou equivalente ao exibido) nunca reescreve o valor', () => {
    for (const unit of UNITS) {
      for (const [field, values] of CASES) {
        for (const v of values) {
          const shown = formatFieldValue(field, v, unit);
          expect({ field, unit, v, r: commitFieldInput(field, shown, v, unit) }).toEqual({ field, unit, v, r: { ok: true, value: v, changed: false } });
          expect({ field, unit, v, r: commitFieldInput(field, ` ${shown} `, v, unit) }).toEqual({ field, unit, v, r: { ok: true, value: v, changed: false } });
        }
      }
    }
  });

  it('formatar o valor reconvertido dá o mesmo texto', () => {
    for (const unit of UNITS) {
      for (const [field, values] of CASES) {
        for (const v of values) {
          const shown = formatFieldValue(field, v, unit);
          const parsed = parseFieldInput(field, shown, unit);
          expect(parsed.ok).toBe(true);
          if (parsed.ok) expect({ field, unit, v, text: formatFieldValue(field, parsed.value, unit) }).toEqual({ field, unit, v, text: shown });
        }
      }
    }
  });

  it('vazio sobre null não muda; texto editado converte; inválido falha', () => {
    expect(commitFieldInput('weightKg', '', null, 'metric')).toEqual({ ok: true, value: null, changed: false });
    expect(commitFieldInput('weightKg', '', 80, 'metric')).toEqual({ ok: true, value: null, changed: true });
    expect(commitFieldInput('weightKg', '82,5', 80, 'metric')).toEqual({ ok: true, value: 82.5, changed: true });
    expect(commitFieldInput('weightKg', '100', null, 'imperial')).toEqual({ ok: true, value: 45.359, changed: true });
    expect(commitFieldInput('weightKg', '80,0', 80, 'metric')).toEqual({ ok: true, value: 80, changed: false });
    expect(commitFieldInput('weightKg', 'abc', 80, 'metric')).toEqual({ ok: false });
  });
});

describe('parseFieldInput — magnitude', () => {
  it('rejeita valores acima de 1e9 e não finitos', () => {
    const huge = '1' + '0'.repeat(20);
    expect(parseFieldInput('reps', huge, 'metric').ok).toBe(false);
    expect(parseFieldInput('weightKg', huge, 'metric').ok).toBe(false);
    expect(parseFieldInput('weightKg', '-' + huge, 'metric').ok).toBe(false);
    expect(parseFieldInput('distanceM', '9'.repeat(400), 'metric').ok).toBe(false);
    expect(parseFieldInput('durationS', '9'.repeat(400), 'metric').ok).toBe(false);
    expect(parseFieldInput('distanceM', '2000000', 'metric').ok).toBe(false); // 2e9 m depois de converter
    expect(parseFieldInput('reps', '1000000000', 'metric')).toEqual({ ok: true, value: 1e9 });
  });
});
