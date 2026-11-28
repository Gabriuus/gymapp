const PATTERN = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

/**
 * Converte um timestamp do SQLite (escrito localmente ou sincronizado do Postgres) para `toISOString()`.
 * Só aceita UTC: sufixo `Z`, offset zero (`+00`, `+00:00`, `+0000`) ou nenhum fuso (tratado como UTC).
 * Offset não nulo rejeita, porque `tsKey` ordena no SQL ignorando o sufixo; aceitá-lo aqui
 * esconderia uma ordenação errada lá.
 */
export function toCanonicalIso(value: string): string {
  const m = PATTERN.exec(value.trim());
  if (!m) throw new Error(`Timestamp inválido: ${value}`);
  const ms = (m[3] ?? '').padEnd(3, '0').slice(0, 3);
  const zone = m[4];
  if (zone !== undefined && zone !== 'Z' && /[1-9]/.test(zone)) {
    throw new Error(`Timestamp fora de UTC (offset ${zone}): ${value}`);
  }
  const date = new Date(`${m[1]}T${m[2]}.${ms}Z`);
  if (Number.isNaN(date.getTime())) throw new Error(`Timestamp inválido: ${value}`);
  return date.toISOString();
}

export function toCanonicalIsoOrNull(value: string | null): string | null {
  return value === null ? null : toCanonicalIso(value);
}

/**
 * Expressão SQL (número em dias julianos) que ordena e compara timestamps UTC em qualquer formato
 * aceito por `toCanonicalIso`: separador 'T' ou espaço, fração opcional, sufixo Z/+00/+00:00/+0000 ou nenhum, espaço em volta.
 * Pressupõe UTC: o app escreve com toISOString() e o PowerSync entrega timestamptz em UTC.
 * Use sempre `tsKey` dos dois lados de uma comparação (inclusive para parâmetros, via CTE),
 * para que instantes iguais produzam exatamente o mesmo número.
 */
export function tsKey(expr: string): string {
  const t = `trim(${expr})`;
  return `(julianday(substr(replace(${t}, ' ', 'T'), 1, 19)) + (CASE WHEN substr(${t}, 20, 1) = '.' THEN CAST(substr(${t}, 20, 4) AS REAL) ELSE 0 END) / 86400.0)`;
}
