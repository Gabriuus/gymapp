/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { parseList } from '@/data/sql/rows';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeCatalogContract } from '@/data/repositories/contract/catalog-contract';

describeCatalogContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});

describe('parseList (secondary_muscles)', () => {
  it('lê JSON gravado pelo app e literal de array do Postgres', () => {
    expect(parseList('["triceps","ombros"]')).toEqual(['triceps', 'ombros']);
    expect(parseList('{triceps,ombros}')).toEqual(['triceps', 'ombros']);
    expect(parseList('{}')).toEqual([]);
    expect(parseList('[]')).toEqual([]);
    expect(parseList(null)).toEqual([]);
  });

  it('create grava JSON', async () => {
    const db = createNodeSqliteDb();
    const repos = createSqlRepos({ db, userId: 'u' });
    const e = await repos.exercises.create({ name: 'X', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: ['a', 'b'], equipment: 'nenhum' });
    expect(await db.getOptional('SELECT secondary_muscles FROM exercises WHERE id = ?', [e.id])).toEqual({ secondary_muscles: '["a","b"]' });
  });
});

describe('sql — exercícios', () => {
  it('archive usa o relógio injetado', async () => {
    const db = createNodeSqliteDb();
    const repos = createSqlRepos({ db, userId: 'u', now: () => new Date('2026-01-02T03:04:05.000Z') });
    const e = await repos.exercises.create({ name: 'X', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum' });
    await repos.exercises.archive(e.id);
    expect((await repos.exercises.get(e.id))?.archivedAt).toBe('2026-01-02T03:04:05.000Z');
  });
});
