/** Valida e normaliza o fim do descanso para `toISOString()`. Lança se não for uma data. */
export function canonicalRestEnd(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Fim de descanso inválido: ${value}`);
  return date.toISOString();
}
