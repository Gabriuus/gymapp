/** Qualquer item com supersérie: exercício de rotina ou de treino. */
export interface Groupable {
  id: string;
  supersetGroup: number | null;
}

const maxGroup = (items: Groupable[]) => items.reduce((m, x) => Math.max(m, x.supersetGroup ?? 0), 0);

/**
 * Normaliza os grupos de uma lista JÁ na ordem final:
 * - um grupo só vale para membros contíguos; o mesmo número reaparecendo depois de outro item vira grupo novo;
 * - grupo com um membro só é desfeito (null);
 * - os grupos são renumerados 1..k na ordem em que aparecem.
 * Não altera a entrada.
 */
export function normalizeSupersets<T extends Groupable>(items: T[]): T[] {
  const runs: { group: number; start: number; end: number }[] = [];
  items.forEach((item, i) => {
    if (item.supersetGroup === null) return;
    const last = runs[runs.length - 1];
    if (last && last.group === item.supersetGroup && last.end === i - 1) last.end = i;
    else runs.push({ group: item.supersetGroup, start: i, end: i });
  });
  const result: T[] = items.map((item) => ({ ...item, supersetGroup: null }));
  let next = 1;
  for (const run of runs) {
    if (run.end === run.start) continue;
    for (let i = run.start; i <= run.end; i++) result[i] = { ...result[i], supersetGroup: next };
    next++;
  }
  return result;
}

/**
 * Liga `id` ao próximo item (o grupo inteiro do próximo entra junto) ou, se os dois já estão no
 * mesmo grupo, separa o grupo nesse ponto. Devolve a lista normalizada; no último item, só normaliza.
 */
export function toggleSupersetWithNext<T extends Groupable>(items: T[], id: string): T[] {
  const i = items.findIndex((x) => x.id === id);
  if (i < 0 || i === items.length - 1) return normalizeSupersets(items);
  const current = items[i];
  const next = items[i + 1];
  const draft: T[] = items.map((x) => ({ ...x }));
  if (current.supersetGroup !== null && current.supersetGroup === next.supersetGroup) {
    const fresh = maxGroup(items) + 1;
    for (let j = i + 1; j < draft.length && items[j].supersetGroup === current.supersetGroup; j++) {
      draft[j] = { ...draft[j], supersetGroup: fresh };
    }
    return normalizeSupersets(draft);
  }
  const group = current.supersetGroup ?? maxGroup(items) + 1;
  draft[i] = { ...draft[i], supersetGroup: group };
  draft[i + 1] = { ...draft[i + 1], supersetGroup: group };
  if (next.supersetGroup !== null) {
    for (let j = i + 2; j < draft.length && items[j].supersetGroup === next.supersetGroup; j++) {
      draft[j] = { ...draft[j], supersetGroup: group };
    }
  }
  return normalizeSupersets(draft);
}

/** Troca o item com o vizinho (−1 sobe, +1 desce). Fora dos limites, devolve a mesma lista. */
export function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
