import { assertValidProfilePatch, mergeProfile } from '../repositories/profile-rules';
import { DEFAULT_PROFILE, type Profile, type ProfileRepo } from '../repositories/types';
import type { SqlDb } from './types';

interface ProfileRow { display_name: string | null; unit_system: string | null; default_rest_seconds: number | null }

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
    async update(patch) {
      assertValidProfilePatch(patch);
      await db.writeTransaction(async (tx) => {
        const row = await read(tx);
        const next = mergeProfile(row ? toProfile(row) : DEFAULT_PROFILE, patch);
        if (row) {
          await tx.execute('UPDATE profiles SET display_name = ?, unit_system = ?, default_rest_seconds = ? WHERE id = ?', [next.displayName, next.unitSystem, next.defaultRestSeconds, userId]);
        } else {
          await tx.execute('INSERT INTO profiles (id, display_name, unit_system, default_rest_seconds) VALUES (?, ?, ?, ?)', [userId, next.displayName, next.unitSystem, next.defaultRestSeconds]);
        }
      });
    },
  };
}
