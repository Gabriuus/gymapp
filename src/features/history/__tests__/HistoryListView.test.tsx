import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { HISTORY_PAGE_SIZE } from '@/features/history/history-data';
import { HistoryListView } from '@/features/history/HistoryListView';
import { renderWithData, testRepos } from '@/testing/render';

describe('HistoryListView', () => {
  it('estado vazio', async () => {
    await renderWithData(<HistoryListView onOpen={jest.fn()} />);
    expect(await screen.findByText('Nenhum treino ainda')).toBeTruthy();
  });

  it('lista, agrupa por mês e abre o detalhe', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-10-30T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    const onOpen = jest.fn();
    await renderWithData(<HistoryListView onOpen={onOpen} />, { repos });

    expect(await screen.findByText('novembro de 2026')).toBeTruthy();
    expect(screen.getByText('outubro de 2026')).toBeTruthy();
    expect(screen.getByText('3 recordes')).toBeTruthy();
    expect(screen.getAllByText('Supino reto (barra)')).toHaveLength(2);

    await fireEvent.press(screen.getAllByLabelText(/^Abrir treino/)[0]);
    expect(onOpen).toHaveBeenCalledWith(id);
  });

  it('carregar mais', async () => {
    const repos = testRepos();
    for (let i = 0; i <= HISTORY_PAGE_SIZE; i++) {
      const day = String(1 + (i % 28)).padStart(2, '0');
      const month = i < 28 ? '10' : '11';
      await finishedWorkout(repos, `2026-${month}-${day}T${String(10 + (i % 10)).padStart(2, '0')}:00:00.000Z`, BENCH_ID, [{ weightKg: 50, reps: 5, done: true }]);
    }
    await renderWithData(<HistoryListView onOpen={jest.fn()} />, { repos });
    await screen.findByText('Carregar mais');
    expect(screen.getAllByLabelText(/^Abrir treino/)).toHaveLength(HISTORY_PAGE_SIZE);
    await fireEvent.press(screen.getByText('Carregar mais'));
    await waitFor(() => expect(screen.getAllByLabelText(/^Abrir treino/)).toHaveLength(HISTORY_PAGE_SIZE + 1));
    expect(screen.queryByText('Carregar mais')).toBeNull();
  });
});
