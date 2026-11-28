import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { renderWithData } from '@/testing/render';

const [BENCH, PULLUP, PLANK] = GLOBAL_EXERCISES;

async function open() {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  await renderWithData(<ExercisePicker visible onClose={onClose} onConfirm={onConfirm} />);
  await screen.findByText(BENCH.name);
  return { onConfirm, onClose };
}

describe('ExercisePicker', () => {
  it('lista o catálogo e busca ignorando acentos', async () => {
    await open();
    expect(screen.getByText(PULLUP.name)).toBeTruthy();
    expect(screen.getByText(PLANK.name)).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('Buscar exercício'), 'SUPÍ');
    await waitFor(() => expect(screen.queryByText(PLANK.name)).toBeNull());
    expect(screen.getByText(BENCH.name)).toBeTruthy();
  });

  it('filtra por músculo e "Todos" limpa', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Costas'));
    await waitFor(() => expect(screen.queryByText(BENCH.name)).toBeNull());
    expect(screen.getByText(PULLUP.name)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Todos'));
    await screen.findByText(BENCH.name);
  });

  it('devolve a seleção na ordem dos toques', async () => {
    const { onConfirm } = await open();
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText(BENCH.name));
    await fireEvent.press(screen.getByText('Adicionar (2)'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0].map((e: { id: string }) => e.id)).toEqual([PLANK.id, BENCH.id]);
  });

  it('desmarcar remove da seleção e sem seleção não confirma', async () => {
    const { onConfirm } = await open();
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText('Selecione exercícios'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('fechar chama onClose', async () => {
    const { onClose } = await open();
    await fireEvent.press(screen.getByLabelText('Fechar'));
    expect(onClose).toHaveBeenCalled();
  });
});
