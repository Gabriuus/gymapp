import type { SetType, SetValues, TrackingType, UnitSystem } from '@/domain/types';
import { formatDuration, fromDisplayWeight, METERS_PER_MILE, toDisplayWeight, weightUnitLabel } from '@/domain/units';
import type { SetField } from '@/domain/validation';

export type ParseResult = { ok: true; value: number | null } | { ok: false; error: string };

/** Dígitos com no máximo um separador decimal (vírgula ou ponto). Sem separador de milhar. */
const DECIMAL = /^-?(\d+([.,]\d*)?|[.,]\d+)$/;

const roundTo = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Número com vírgula decimal e sem separador de milhar (é o que aparece num campo editável). */
export function formatDecimal(n: number, maxFractionDigits: number): string {
  return String(roundTo(n, maxFractionDigits)).replace('.', ',');
}

function parseDecimal(text: string): number | null {
  return DECIMAL.test(text) ? Number(text.replace(',', '.')) : null;
}

function parseDuration(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text);
  const short = /^(\d+):([0-5]\d)$/.exec(text);
  if (short) return Number(short[1]) * 60 + Number(short[2]);
  const long = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(text);
  if (long) return Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]);
  return null;
}

const toDisplayDistance = (meters: number, unit: UnitSystem) => (unit === 'metric' ? meters / 1000 : meters / METERS_PER_MILE);

/** Maior magnitude aceita na digitação: acima disso o campo exibiria notação científica ("1e+20"). */
const MAX_INPUT_MAGNITUDE = 1e9;

function checked(value: number): ParseResult {
  return Number.isFinite(value) && Math.abs(value) <= MAX_INPUT_MAGNITUDE
    ? { ok: true, value }
    : { ok: false, error: 'Número grande demais' };
}

/**
 * Texto digitado → valor armazenado (kg, metros, segundos). Vazio → null.
 * Não valida regras do domínio (inteiro, faixa do RPE...): isso é do `validateSet`.
 * Rejeita só o que não cabe num campo: não finito ou acima de 1e9 em módulo.
 */
export function parseFieldInput(field: SetField, text: string, unit: UnitSystem): ParseResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (field === 'durationS') {
    const seconds = parseDuration(trimmed);
    return seconds === null ? { ok: false, error: 'Use segundos ou m:ss' } : checked(seconds);
  }
  const n = parseDecimal(trimmed);
  if (n === null) return { ok: false, error: 'Número inválido' };
  if (field === 'weightKg') return checked(roundTo(fromDisplayWeight(n, unit), 3));
  if (field === 'distanceM') return checked(roundTo(unit === 'metric' ? n * 1000 : n * METERS_PER_MILE, 2));
  return checked(n);
}

export type CommitResult = { ok: true; value: number | null; changed: boolean } | { ok: false };

/**
 * O que gravar quando o usuário sai de um campo. Se o texto é exatamente o que o campo exibiria
 * para o valor atual, nada muda: a exibição arredonda (lb com 1 casa, km com 2...) e reconverter
 * esse texto alteraria o valor armazenado sem o usuário ter editado nada.
 */
export function commitFieldInput(field: SetField, text: string, currentValue: number | null, unit: UnitSystem): CommitResult {
  if (text.trim() === formatFieldValue(field, currentValue, unit)) return { ok: true, value: currentValue, changed: false };
  const parsed = parseFieldInput(field, text, unit);
  if (!parsed.ok) return { ok: false };
  return { ok: true, value: parsed.value, changed: parsed.value !== currentValue };
}

/** Valor armazenado → texto do campo, na unidade do perfil. null → ''. */
export function formatFieldValue(field: SetField, value: number | null, unit: UnitSystem): string {
  if (value === null) return '';
  switch (field) {
    case 'weightKg':
      return formatDecimal(toDisplayWeight(value, unit), unit === 'metric' ? 2 : 1);
    case 'reps':
      return String(value);
    case 'durationS':
      return formatDuration(value);
    case 'distanceM':
      return formatDecimal(toDisplayDistance(value, unit), 2);
    case 'rpe':
      return formatDecimal(value, 1);
  }
}

/** Cabeçalho da coluna. Em peso corporal, o peso é carga extra (`+kg`). */
export function fieldLabel(field: SetField, trackingType: TrackingType, unit: UnitSystem): string {
  switch (field) {
    case 'weightKg':
      return trackingType === 'bodyweight_reps' ? `+${weightUnitLabel(unit)}` : weightUnitLabel(unit);
    case 'reps':
      return 'Reps';
    case 'durationS':
      return 'Tempo';
    case 'distanceM':
      return unit === 'metric' ? 'km' : 'mi';
    case 'rpe':
      return 'RPE';
  }
}

/** Nome por extenso (acessibilidade e mensagens de erro). */
export const FIELD_NAMES: Record<SetField, string> = {
  weightKg: 'Peso', reps: 'Reps', durationS: 'Tempo', distanceM: 'Distância', rpe: 'RPE',
};

/** Teclado do campo: inteiro, decimal ou tempo (`m:ss`). */
export function fieldKind(field: SetField): 'decimal' | 'integer' | 'time' {
  if (field === 'reps') return 'integer';
  if (field === 'durationS') return 'time';
  return 'decimal';
}

const CYCLE: Record<SetType, SetType> = { normal: 'warmup', warmup: 'drop', drop: 'failure', failure: 'normal' };

/** Tocar no número da série: normal → aquecimento → drop → falha → normal. */
export function nextSetType(t: SetType): SetType {
  return CYCLE[t];
}

const LETTERS: Partial<Record<SetType, string>> = { warmup: 'A', drop: 'D', failure: 'F' };

/** Rótulo de cada série: as normais são numeradas 1..n (só elas contam); as outras viram A, D ou F. */
export function setBadges(types: SetType[]): string[] {
  let n = 0;
  return types.map((t) => LETTERS[t] ?? String(++n));
}

export const SET_TYPE_NAMES: Record<SetType, string> = { normal: 'Normal', warmup: 'Aquecimento', drop: 'Drop', failure: 'Falha' };

/** Texto do "Anterior" (e de qualquer resumo de série) por `tracking_type`. */
export function formatSetValues(trackingType: TrackingType, v: SetValues | null, unit: UnitSystem): string {
  if (!v) return '—';
  const u = weightUnitLabel(unit);
  const weight = (kg: number) => formatDecimal(toDisplayWeight(kg, unit), unit === 'metric' ? 2 : 1);
  switch (trackingType) {
    case 'weight_reps':
      return v.weightKg !== null && v.reps !== null ? `${weight(v.weightKg)} ${u} × ${v.reps}` : '—';
    case 'bodyweight_reps': {
      if (v.reps === null) return '—';
      if (v.weightKg === null || v.weightKg === 0) return `${v.reps} reps`;
      const sign = v.weightKg > 0 ? '+' : '';
      return `${sign}${weight(v.weightKg)} ${u} × ${v.reps}`;
    }
    case 'duration': {
      if (v.durationS === null) return '—';
      const time = formatDuration(v.durationS);
      return v.weightKg !== null && v.weightKg !== 0 ? `${weight(v.weightKg)} ${u} · ${time}` : time;
    }
    case 'distance_duration': {
      if (v.distanceM === null || v.durationS === null) return '—';
      const distanceUnit = unit === 'metric' ? 'km' : 'mi';
      return `${formatDecimal(toDisplayDistance(v.distanceM, unit), 2)} ${distanceUnit} · ${formatDuration(v.durationS)}`;
    }
  }
}
