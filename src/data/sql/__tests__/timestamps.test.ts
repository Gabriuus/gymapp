/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';
import { toCanonicalIso, toCanonicalIsoOrNull, tsKey } from '@/data/sql/timestamps';

describe('toCanonicalIso', () => {
  it('normaliza formatos locais e do Postgres', () => {
    expect(toCanonicalIso('2026-11-26T10:00:00.500Z')).toBe('2026-11-26T10:00:00.500Z');
    expect(toCanonicalIso('2026-11-26 10:00:00Z')).toBe('2026-11-26T10:00:00.000Z');
    expect(toCanonicalIso('2026-11-26 10:00:00+00')).toBe('2026-11-26T10:00:00.000Z');
    expect(toCanonicalIso('2026-11-26 10:00:00.123456+00:00')).toBe('2026-11-26T10:00:00.123Z');
    expect(toCanonicalIso('2026-11-26 07:00:00-03')).toBe('2026-11-26T10:00:00.000Z');
  });

  it('rejeita entrada inválida', () => {
    expect(() => toCanonicalIso('ontem')).toThrow();
  });

  it('OrNull preserva null', () => {
    expect(toCanonicalIsoOrNull(null)).toBeNull();
    expect(toCanonicalIsoOrNull('2026-11-26 10:00:00Z')).toBe('2026-11-26T10:00:00.000Z');
  });
});

describe('tsKey', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE t (id TEXT, ts TEXT)');
  const insert = db.prepare('INSERT INTO t (id, ts) VALUES (?, ?)');
  insert.run('a', '2026-11-26T10:00:00.500Z');
  insert.run('b', '2026-11-26 10:00:00Z');
  insert.run('c', '2026-11-26 10:00:00.5+00');
  insert.run('d', '2026-11-25T23:59:59.999Z');
  insert.run('e', '2026-11-26 10:00:01+00:00');

  it('ordena pelo instante, misturando formatos', () => {
    const rows = db.prepare(`SELECT id FROM t ORDER BY ${tsKey('ts')}, id`).all() as { id: string }[];
    expect(rows.map((r) => r.id)).toEqual(['d', 'b', 'a', 'c', 'e']);
  });

  it('instantes iguais em formatos diferentes empatam', () => {
    const row = db.prepare(`SELECT COUNT(*) AS n FROM t x JOIN t y ON ${tsKey('x.ts')} = ${tsKey('y.ts')} WHERE x.id = 'a' AND y.id = 'c'`).get() as { n: number };
    expect(row.n).toBe(1);
  });
});
