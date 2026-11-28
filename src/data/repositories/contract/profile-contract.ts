import type { Repos, ReposFactory } from '../types';
import { DEFAULT_PROFILE } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeProfileContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — perfil`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('devolve o padrão sem linha', async () => {
      expect(await repos.profile.get()).toEqual(DEFAULT_PROFILE);
    });

    it('cria e atualiza mesclando o patch', async () => {
      await repos.profile.update({ displayName: 'Ana' });
      expect(await repos.profile.get()).toEqual({ ...DEFAULT_PROFILE, displayName: 'Ana' });
      await repos.profile.update({ unitSystem: 'imperial', displayName: undefined });
      expect(await repos.profile.get()).toEqual({ displayName: 'Ana', unitSystem: 'imperial', defaultRestSeconds: 90 });
      await repos.profile.update({ defaultRestSeconds: 120 });
      expect((await repos.profile.get()).defaultRestSeconds).toBe(120);
    });

    it('valida descanso e unidade', async () => {
      await expect(repos.profile.update({ defaultRestSeconds: -1 })).rejects.toThrow();
      await expect(repos.profile.update({ defaultRestSeconds: 3601 })).rejects.toThrow();
      await expect(repos.profile.update({ defaultRestSeconds: 90.5 })).rejects.toThrow();
      await expect(repos.profile.update({ unitSystem: 'parsecs' as never })).rejects.toThrow();
      expect(await repos.profile.get()).toEqual(DEFAULT_PROFILE);
    });

    it('notifica assinantes', async () => {
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.profile.update({ displayName: 'Ana' });
      await eventually(() => calls > 0);
      off();
    });
  });
}
