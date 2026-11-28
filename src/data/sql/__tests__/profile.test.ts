/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeProfileContract } from '@/data/repositories/contract/profile-contract';

describeProfileContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});

/**
 * Antes do primeiro sync a linha local não existe, mas a do servidor sim (trigger handle_new_user).
 * O PowerSync sobe o INSERT local como PUT com as colunas escritas, e o upsert do PostgREST só
 * atualiza as colunas enviadas: escrever os padrões aqui sobrescreveria preferências do servidor.
 */
describe('sql — profile.update escreve só as colunas do patch', () => {
  const USER = 'u1';

  it('sem linha local, insere só id e as colunas do patch', async () => {
    const db = createNodeSqliteDb({ logWrites: true });
    const repos = createSqlRepos({ db, userId: USER });
    await repos.profile.update({ displayName: 'Ana' });
    expect(db.writes).toEqual(['INSERT INTO profiles (id, display_name) VALUES (?, ?)']);
    expect(await db.getAll('SELECT id, display_name, unit_system, default_rest_seconds FROM profiles')).toEqual([
      { id: USER, display_name: 'Ana', unit_system: null, default_rest_seconds: null },
    ]);
    expect(await repos.profile.get()).toEqual({ displayName: 'Ana', unitSystem: 'metric', defaultRestSeconds: 90 });
  });

  it('com linha local, atualiza só as colunas do patch', async () => {
    const db = createNodeSqliteDb({ logWrites: true });
    await db.execute('INSERT INTO profiles (id, display_name, unit_system, default_rest_seconds) VALUES (?, ?, ?, ?)', [USER, 'Ana', 'imperial', 60]);
    db.writes.length = 0;
    const repos = createSqlRepos({ db, userId: USER });
    await repos.profile.update({ defaultRestSeconds: 120, displayName: undefined });
    expect(db.writes).toEqual(['UPDATE profiles SET default_rest_seconds = ? WHERE id = ?']);
    expect(await repos.profile.get()).toEqual({ displayName: 'Ana', unitSystem: 'imperial', defaultRestSeconds: 120 });
  });

  it('patch vazio não escreve nada', async () => {
    const db = createNodeSqliteDb({ logWrites: true });
    const repos = createSqlRepos({ db, userId: USER });
    await repos.profile.update({});
    expect(db.writes).toEqual([]);
  });

  it('linha sincronizada com colunas nulas lê os padrões', async () => {
    const db = createNodeSqliteDb();
    await db.execute('INSERT INTO profiles (id, unit_system) VALUES (?, ?)', [USER, 'imperial']);
    const repos = createSqlRepos({ db, userId: USER });
    expect(await repos.profile.get()).toEqual({ displayName: '', unitSystem: 'imperial', defaultRestSeconds: 90 });
  });
});
