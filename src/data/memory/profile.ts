import { assertValidProfilePatch, mergeProfile } from '../repositories/profile-rules';
import { DEFAULT_PROFILE, type ProfileRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryProfileRepo(store: MemoryStore): ProfileRepo {
  return {
    async get() {
      return { ...(store.profile ?? DEFAULT_PROFILE) };
    },
    async update(patch) {
      assertValidProfilePatch(patch);
      store.profile = mergeProfile(store.profile ?? DEFAULT_PROFILE, patch);
      store.changed();
    },
    async isPrivate() {
      return store.isPrivate === true;
    },
    async username() {
      return store.username ?? null;
    },
    async role() {
      return store.role === 'admin' ? 'admin' : 'user';
    },
  };
}
