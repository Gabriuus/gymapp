import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetTypeLegendButton } from '@/features/workout/components/SetTypeLegend';
import { SET_TYPE_HELP } from '@/features/workout/set-type-help';

describe('legenda dos tipos de série', () => {
  it('tem as quatro entradas em ordem', () => {
    expect(SET_TYPE_HELP.map((h) => h.badge)).toEqual(['1', 'A', 'D', 'F']);
    expect(SET_TYPE_HELP.map((h) => h.title)).toEqual(['Normal', 'Aquecimento', 'Drop set', 'Até a falha']);
  });

  it('abre e fecha o modal', async () => {
    await render(<SetTypeLegendButton />);
    expect(screen.queryByText('Aquecimento')).toBeNull();
    await fireEvent.press(screen.getByLabelText('O que significam A, D e F?'));
    expect(screen.getByText('Aquecimento')).toBeTruthy();
    expect(screen.getByText(/Não conta para volume nem recordes/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Entendi'));
    expect(screen.queryByText('Aquecimento')).toBeNull();
  });
});
