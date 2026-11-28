import { fireEvent, render, screen } from '@testing-library/react-native';
import { FieldCell } from '@/features/workout/components/FieldCell';

describe('FieldCell', () => {
  it('mostra o valor gravado e grava o digitado ao sair, convertendo', async () => {
    const onCommit = jest.fn();
    await render(<FieldCell field="weightKg" value={80} unit="metric" accessibilityLabel="Peso" onCommit={onCommit} />);
    const input = screen.getByLabelText('Peso');
    expect(input.props.value).toBe('80');
    await fireEvent.changeText(input, '82,5');
    expect(screen.getByLabelText('Peso').props.value).toBe('82,5');
    await fireEvent(screen.getByLabelText('Peso'), 'blur');
    expect(onCommit).toHaveBeenCalledWith(82.5);
  });

  it('não grava se nada mudou e não grava texto inválido', async () => {
    const onCommit = jest.fn();
    const onDraftChange = jest.fn();
    await render(<FieldCell field="reps" value={8} unit="metric" accessibilityLabel="Reps" onCommit={onCommit} onDraftChange={onDraftChange} />);
    await fireEvent.changeText(screen.getByLabelText('Reps'), '8');
    await fireEvent(screen.getByLabelText('Reps'), 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDraftChange).toHaveBeenLastCalledWith(undefined);
    await fireEvent.changeText(screen.getByLabelText('Reps'), 'oito');
    expect(onDraftChange).toHaveBeenLastCalledWith('oito');
    await fireEvent(screen.getByLabelText('Reps'), 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Reps').props.value).toBe('oito');
  });

  it('peso em lb grava em kg', async () => {
    const onCommit = jest.fn();
    await render(<FieldCell field="weightKg" value={null} unit="imperial" accessibilityLabel="Peso" onCommit={onCommit} />);
    await fireEvent.changeText(screen.getByLabelText('Peso'), '100');
    await fireEvent(screen.getByLabelText('Peso'), 'blur');
    expect(onCommit).toHaveBeenCalledWith(45.359);
  });

  it('sair sem editar não grava, nem em lb nem com valor de precisão quebrada', async () => {
    for (const [field, value, unit] of [
      ['weightKg', 80, 'imperial'], ['weightKg', 82.555, 'metric'], ['distanceM', 5234, 'metric'], ['weightKg', 101.3, 'imperial'],
    ] as const) {
      const onCommit = jest.fn();
      const view = await render(<FieldCell field={field} value={value} unit={unit} accessibilityLabel="Campo" onCommit={onCommit} />);
      const input = screen.getByLabelText('Campo');
      await fireEvent(input, 'focus');
      await fireEvent.changeText(input, input.props.value);
      await fireEvent(screen.getByLabelText('Campo'), 'blur');
      expect(onCommit).not.toHaveBeenCalled();
      await view.unmount();
    }
  });
});
