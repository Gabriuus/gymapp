/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EQUIPMENT_LABELS, MUSCLE_FILTERS, MUSCLE_LABELS, equipmentLabel, muscleLabel } from '@/features/exercises/labels';

const CATALOG = join(__dirname, '../../../../supabase/migrations/20261128000100_exercise_catalog.sql');
const ROW = /\('([^']+)', '(\w+)', '(\w+)', array\[([^\]]*)\](?:::text\[\])?, '(\w+)'\)/g;

function catalogVocabulary() {
  const primary = new Set<string>();
  const secondary = new Set<string>();
  const equipment = new Set<string>();
  let rows = 0;
  for (const m of readFileSync(CATALOG, 'utf8').matchAll(ROW)) {
    rows++;
    primary.add(m[3]);
    for (const s of m[4].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) secondary.add(s);
    equipment.add(m[5]);
  }
  return { rows, primary, secondary, equipment };
}

describe('rótulos do catálogo', () => {
  const vocab = catalogVocabulary();

  it('o parser lê o catálogo inteiro', () => {
    expect(vocab.rows).toBeGreaterThanOrEqual(100);
  });

  it('todo músculo e equipamento tem rótulo PT-BR', () => {
    for (const m of [...vocab.primary, ...vocab.secondary]) expect(MUSCLE_LABELS[m]).toBeDefined();
    for (const e of vocab.equipment) expect(EQUIPMENT_LABELS[e]).toBeDefined();
  });

  it('todo músculo primário tem chip de filtro', () => {
    for (const m of vocab.primary) expect(MUSCLE_FILTERS).toContain(m);
  });

  it('valor desconhecido cai no próprio valor', () => {
    expect(muscleLabel('peito')).toBe('Peito');
    expect(muscleLabel('xyz')).toBe('xyz');
    expect(equipmentLabel('maquina')).toBe('Máquina');
  });
});
