import { fireEvent, render, screen } from '@testing-library/react-native';
import { NoteField } from '@/features/workout/components/NoteField';

describe('NoteField', () => {
  it('grava ao sair só se mudou', async () => {
    const onCommit = jest.fn();
    await render(<NoteField value="banco 3" accessibilityLabel="Nota" placeholder="Anotação" onCommit={onCommit} />);
    const input = screen.getByLabelText('Nota');
    await fireEvent(input, 'focus');
    await fireEvent(input, 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, 'banco 4');
    await fireEvent(input, 'blur');
    expect(onCommit).toHaveBeenCalledWith('banco 4');
  });
});
