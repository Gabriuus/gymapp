import type { RoutineDetail } from '@/domain/types';
import type { ReposFactory } from '../types';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from './fixtures';

export const COACH_ID = '99999999-0000-4000-8000-000000000009';

export const coachedRoutine = (id: string, name: string): RoutineDetail => ({
  id,
  name,
  notes: '',
  position: 0,
  exercises: [{
    id: `${id}-e`, exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito',
    sets: [{ id: `${id}-s`, position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 8, targetRepsMax: null, targetDurationS: null, targetDistanceM: null }],
  }],
});

export function describeCoachingContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — @usuário e rotinas vinculadas`, () => {
    it('@usuário é null sem valor e lido quando sincronizado', async () => {
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES })).profile.username()).toBeNull();
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, username: 'aluno_1' })).profile.username()).toBe('aluno_1');
    });

    it('coachOf distingue rotina vinculada de rotina própria', async () => {
      const coached = coachedRoutine('r-coach', 'Push do treinador');
      const repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, coachedRoutines: [{ detail: coached, coachId: COACH_ID }] });
      await repos.routines.save({ ...coachedRoutine('r-own', 'Minha'), position: 1 });
      expect(await repos.routines.coachOf('r-coach')).toBe(COACH_ID);
      expect(await repos.routines.coachOf('r-own')).toBeNull();
      expect(await repos.routines.coachOf('desconhecida')).toBeNull();
      expect((await repos.routines.list()).map((r) => r.name)).toEqual(['Push do treinador', 'Minha']);
      expect(await repos.routines.get('r-coach')).toEqual(coached);
    });
  });
}
