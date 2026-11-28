import type { RestTimerState } from './types';

/**
 * Data e hora ISO com fuso obrigatório. Mesmo formato aceito por `toCanonicalIso` (separador 'T' ou
 * espaço, fração opcional, sufixo Z/±hh/±hh:mm/±hhmm), mas aqui o fuso não pode faltar e pode ser
 * qualquer offset: o valor é normalizado para UTC antes de gravar.
 */
const PATTERN = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/;

/** Valida e normaliza o fim do descanso para `toISOString()`. Lança se não for data+hora com fuso. */
export function canonicalRestEnd(value: string): string {
  const m = PATTERN.exec(value.trim());
  if (!m) throw new Error(`Fim de descanso inválido: ${value}`);
  const ms = (m[3] ?? '').padEnd(3, '0').slice(0, 3);
  const z = m[4];
  const zone = z === 'Z' ? 'Z' : `${z.slice(0, 3)}:${z.length > 3 ? z.slice(-2) : '00'}`;
  const date = new Date(`${m[1]}T${m[2]}.${ms}${zone}`);
  if (Number.isNaN(date.getTime())) throw new Error(`Fim de descanso inválido: ${value}`);
  return date.toISOString();
}

/** Valida o estado inteiro: `workoutId` não vazio e fim do descanso canônico. */
export function canonicalRestState(state: RestTimerState): RestTimerState {
  if (state.workoutId.trim() === '') throw new Error('Timer de descanso sem treino');
  return { workoutId: state.workoutId, restEndsAt: canonicalRestEnd(state.restEndsAt) };
}
