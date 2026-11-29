import { assertValidProfilePatch } from '../repositories/profile-rules';
import { DEFAULT_PROFILE, type Profile, type ProfileRepo } from '../repositories/types';
import type { SqlDb, SqlParam } from './types';

interface ProfileRow { display_name: string | null; unit_system: string | null; default_rest_seconds: number | null }

const COLUMNS = {
  displayName: 'display_name',
  unitSystem: 'unit_system',
  defaultRestSeconds: 'default_rest_seconds',
} as const satisfies Record<keyof Profile, keyof ProfileRow>;

const toProfile = (r: ProfileRow): Profile => ({
  displayName: r.display_name ?? DEFAULT_PROFILE.displayName,
  unitSystem: r.unit_system === 'imperial' ? 'imperial' : 'metric',
  defaultRestSeconds: r.default_rest_seconds ?? DEFAULT_PROFILE.defaultRestSeconds,
});

export function sqlProfileRepo(db: SqlDb, userId: string): ProfileRepo {
  const read = (ex: Pick<SqlDb, 'getOptional'>) =>
    ex.getOptional<ProfileRow>('SELECT display_name, unit_system, default_rest_seconds FROM profiles WHERE id = ?', [userId]);

  return {
    async get() {
      const row = await read(db);
      return row ? toProfile(row) : { ...DEFAULT_PROFILE };
    },
    /**
     * Escreve só as colunas do patch, nunca os padrões. Antes do primeiro sync a linha local não
     * existe, mas a do servidor sim: o INSERT local sobe como PUT (upsert) só com essas colunas, e
     * o PostgREST atualiza só as colunas enviadas, preservando as preferências do servidor.
     */
    async update(patch) {
      assertValidProfilePatch(patch);
      const cols: [keyof ProfileRow, SqlParam][] = [];
      for (const key of Object.keys(COLUMNS) as (keyof Profile)[]) {
        const value = patch[key];
        if (value !== undefined) cols.push([COLUMNS[key], value]);
      }
      if (cols.length === 0) return;
      await db.writeTransaction(async (tx) => {
        const row = await read(tx);
        if (!row) {
          await tx.execute(
            `INSERT INTO profiles (id, ${cols.map(([c]) => c).join(', ')}) VALUES (?${', ?'.repeat(cols.length)})`,
            [userId, ...cols.map(([, v]) => v)],
          );
          return;
        }
        const changed = cols.filter(([c, v]) => row[c] !== v);
        if (changed.length === 0) return;
        await tx.execute(
          `UPDATE profiles SET ${changed.map(([c]) => `${c} = ?`).join(', ')} WHERE id = ?`,
          [...changed.map(([, v]) => v), userId],
        );
      });
    },
    async isPrivate() {
      const row = await db.getOptional<{ is_private: number | boolean | null }>('SELECT is_private FROM profiles WHERE id = ?', [userId]);
      return row?.is_private === 1 || row?.is_private === true;
    },
    async username() {
      const row = await db.getOptional<{ username: string | null }>('SELECT username FROM profiles WHERE id = ?', [userId]);
      return row?.username ?? null;
    },
    async role() {
      const row = await db.getOptional<{ role: string | null }>('SELECT role FROM profiles WHERE id = ?', [userId]);
      return row?.role === 'admin' ? 'admin' : 'user';
    },
  };
}
