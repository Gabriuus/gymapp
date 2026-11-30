import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { emptyRoutine } from '@/features/routines/routine-draft';
import { renderWithData, testRepos } from '@/testing/render';

const BENCH = GLOBAL_EXERCISES[0].name;
const PULLUP = GLOBAL_EXERCISES[1].name;

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

const callbacks = () => ({ onSaved: jest.fn(), onCancel: jest.fn(), onDeleted: jest.fn() });

describe('RoutineEditor', () => {
  it('cria uma rotina com supersérie e alvo', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<RoutineEditor initial={emptyRoutine('r-new')} isNew newId={counter()} {...cb} />);

    await fireEvent.changeText(screen.getByLabelText('Nome da rotina'), 'Push');
    await fireEvent.press(screen.getByText('Adicionar exercício'));
    await fireEvent.press(await screen.findByText(BENCH));
    await fireEvent.press(screen.getByText(PULLUP));
    await fireEvent.press(screen.getByText('Adicionar (2)'));

    await fireEvent.press(await screen.findByLabelText(`Agrupar ${BENCH} com o próximo`));
    const reps = screen.getByLabelText(`Alvo Reps, série 1, ${BENCH}`);
    await fireEvent.changeText(reps, '8');
    await fireEvent(reps, 'blur');
    await fireEvent.press(screen.getByLabelText(`Descanso de ${PULLUP}`));

    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledTimes(1));

    const saved = await repos.routines.get('r-new');
    expect(saved?.name).toBe('Push');
    expect(saved?.position).toBe(0);
    expect(saved?.exercises.map((e) => [e.exerciseId, e.position, e.supersetGroup])).toEqual([[BENCH_ID, 0, 1], [PULLUP_ID, 1, 1]]);
    expect(saved?.exercises[0].sets.map((s) => s.targetReps)).toEqual([8, null, null]);
    expect(saved?.exercises[1].restSeconds).toBe(30);
  });

  it('salva faixa de repetições e anotações da rotina', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<RoutineEditor initial={emptyRoutine('r-new')} isNew newId={counter()} {...cb} />);

    await fireEvent.changeText(screen.getByLabelText('Nome da rotina'), 'Push');
    await fireEvent.changeText(screen.getByLabelText('Anotações da rotina'), 'Foco em técnica');
    await fireEvent.press(screen.getByText('Adicionar exercício'));
    await fireEvent.press(await screen.findByText(BENCH));
    await fireEvent.press(screen.getByText('Adicionar (1)'));

    const reps = await screen.findByLabelText(`Alvo Reps, série 1, ${BENCH}`);
    await fireEvent.changeText(reps, '12 - 8');
    await fireEvent(reps, 'blur');
    expect(screen.getByLabelText(`Alvo Reps, série 1, ${BENCH}`).props.value).toBe('8-12');
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledTimes(1));

    const saved = await repos.routines.get('r-new');
    expect(saved?.notes).toBe('Foco em técnica');
    expect(saved?.exercises[0].sets[0]).toMatchObject({ targetReps: 8, targetRepsMax: 12 });
  });

  it('não salva sem nome', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<RoutineEditor initial={emptyRoutine('r-new')} isNew newId={counter()} {...cb} />);
    await fireEvent.press(screen.getByText('Salvar'));
    expect(await screen.findByText('Dê um nome à rotina.')).toBeTruthy();
    expect(cb.onSaved).not.toHaveBeenCalled();
    expect(await repos.routines.list()).toEqual([]);
  });

  it('nova rotina vai para o fim da lista', async () => {
    const repos = testRepos();
    await repos.routines.save({ id: 'r0', name: 'Antiga', notes: '', position: 4, exercises: [] });
    const cb = callbacks();
    const initial: RoutineDetail = {
      id: 'r-new', name: 'Pull', notes: '', position: 0,
      exercises: [{ id: 'e1', exerciseId: PULLUP_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
    };
    await renderWithData(<RoutineEditor initial={initial} isNew newId={counter()} {...cb} />, { repos });
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalled());
    expect((await repos.routines.get('r-new'))?.position).toBe(5);
  });

  it('edita e exclui com confirmação', async () => {
    const repos = testRepos();
    const routine: RoutineDetail = {
      id: 'r1', name: 'Legs', notes: '', position: 2,
      exercises: [{ id: 'e1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
    };
    await repos.routines.save(routine);
    const cb = callbacks();
    await renderWithData(<RoutineEditor initial={routine} isNew={false} newId={counter()} {...cb} />, { repos });

    await fireEvent.changeText(screen.getByLabelText('Nome da rotina'), 'Pernas');
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalled());
    expect(await repos.routines.get('r1')).toMatchObject({ name: 'Pernas', position: 2 });

    await fireEvent.press(screen.getByText('Excluir rotina'));
    expect(await screen.findByText('Excluir rotina?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Excluir'));
    await waitFor(() => expect(cb.onDeleted).toHaveBeenCalled());
    expect(await repos.routines.get('r1')).toBeNull();
  });

  it('falha ao excluir mostra mensagem e não sai da tela', async () => {
    const repos = testRepos();
    const routine: RoutineDetail = { id: 'r1', name: 'Legs', notes: '', position: 0, exercises: [] };
    await repos.routines.save(routine);
    jest.spyOn(repos.routines, 'delete').mockRejectedValue(new Error('falhou'));
    const cb = callbacks();
    await renderWithData(<RoutineEditor initial={routine} isNew={false} newId={counter()} {...cb} />, { repos });
    await fireEvent.press(screen.getByText('Excluir rotina'));
    await fireEvent.press(await screen.findByText('Excluir'));
    expect(await screen.findByText('Não foi possível excluir a rotina.')).toBeTruthy();
    expect(cb.onDeleted).not.toHaveBeenCalled();
  });
});
