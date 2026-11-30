import { fireEvent, render, screen } from '@testing-library/react-native';
import { HELP_SECTIONS } from '@/features/help/help-content';
import { HelpView } from '@/features/help/HelpView';

describe('HelpView', () => {
  it('abre e fecha as seções', async () => {
    await render(<HelpView onClose={jest.fn()} />);
    const first = HELP_SECTIONS[0];
    const item = `• ${first.items[0]}`;
    expect(screen.getByText(first.title)).toBeTruthy();
    expect(screen.queryByText(item)).toBeNull();
    await fireEvent.press(screen.getByText(first.title));
    expect(screen.getByText(item)).toBeTruthy();
    await fireEvent.press(screen.getByText(first.title));
    expect(screen.queryByText(item)).toBeNull();
  });

  it('voltar', async () => {
    const onClose = jest.fn();
    await render(<HelpView onClose={onClose} />);
    await fireEvent.press(screen.getByLabelText('Voltar'));
    expect(onClose).toHaveBeenCalled();
  });

  it('tem as seções principais', () => {
    expect(HELP_SECTIONS.map((s) => s.id)).toEqual(['treino', 'rotinas', 'historico', 'treinador', 'social', 'instalar', 'conta']);
    for (const s of HELP_SECTIONS) expect(s.items.length).toBeGreaterThan(0);
  });
});
