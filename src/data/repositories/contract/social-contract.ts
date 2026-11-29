import type { ReposFactory } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';

export function describeSocialContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — perfil privado`, () => {
    it('público por padrão e privado quando sincronizado assim', async () => {
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES })).profile.isPrivate()).toBe(false);
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, isPrivate: true })).profile.isPrivate()).toBe(true);
    });
  });
}
