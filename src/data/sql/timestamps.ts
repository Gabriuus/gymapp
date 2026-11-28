const PATTERN = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

/** Converte um timestamp do SQLite (escrito localmente ou sincronizado do Postgres) para `toISOString()`. */
export function toCanonicalIso(value: string): string {
  const m = PATTERN.exec(value.trim());
  if (!m) throw new Error(`Timestamp inválido: ${value}`);
  const ms = (m[3] ?? '').padEnd(3, '0').slice(0, 3);
  let zone = m[4] ?? 'Z';
  if (zone !== 'Z') {
    const digits = zone.slice(1).replace(':', '');
    zone = `${zone[0]}${digits.slice(0, 2)}:${(digits.slice(2) || '00').padEnd(2, '0')}`;
  }
  const date = new Date(`${m[1]}T${m[2]}.${ms}${zone}`);
  if (Number.isNaN(date.getTime())) throw new Error(`Timestamp inválido: ${value}`);
  return date.toISOString();
}

export function toCanonicalIsoOrNull(value: string | null): string | null {
  return value === null ? null : toCanonicalIso(value);
}

/**
 * Expressão SQL (número em dias julianos) que ordena e compara timestamps UTC em qualquer formato
 * aceito por `toCanonicalIso`: separador 'T' ou espaço, fração opcional, sufixo Z/+00/+00:00.
 * Pressupõe UTC: o app escreve com toISOString() e o PowerSync entrega timestamptz em UTC.
 * Use sempre `tsKey` dos dois lados de uma comparação (inclusive para parâmetros, via CTE),
 * para que instantes iguais produzam exatamente o mesmo número.
 */
export function tsKey(expr: string): string {
  return `(julianday(substr(replace(${expr}, ' ', 'T'), 1, 19)) + (CASE WHEN substr(${expr}, 20, 1) = '.' THEN CAST(substr(${expr}, 20, 4) AS REAL) ELSE 0 END) / 86400.0)`;
}
