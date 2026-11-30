export interface RepsRange {
  min: number | null;
  max: number | null;
}

/**
 * Reps da rotina (spec §16.1): "10", "8-12" (também "8 - 12" e "8–12") ou vazio.
 * Faixa digitada ao contrário é reordenada; faixa com os dois números iguais vira um número só.
 * Devolve null para texto inválido.
 */
export function parseRepsRange(text: string): RepsRange | null {
  const t = text.trim();
  if (!t) return { min: null, max: null };
  if (/^\d{1,3}$/.test(t)) return { min: Number(t), max: null };
  const range = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(t);
  if (!range) return null;
  const a = Number(range[1]);
  const b = Number(range[2]);
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return { min, max: max > min ? max : null };
}

export function formatRepsRange(min: number | null, max: number | null): string {
  if (min === null) return '';
  return max !== null ? `${min}-${max}` : String(min);
}
