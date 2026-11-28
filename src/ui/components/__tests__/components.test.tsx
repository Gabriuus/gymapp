import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, Chip, ConfirmDialog, EmptyState, NumericField, TextField } from '@/ui/components';

describe('Button', () => {
  it('dispara onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Salvar" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Salvar'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('desabilitado ou carregando não dispara', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Desabilitado" onPress={onPress} disabled />
        <Button label="Carregando" onPress={onPress} loading />
      </>,
    );
    await fireEvent.press(screen.getByText('Desabilitado'));
    await fireEvent.press(screen.getByLabelText('Carregando'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('ConfirmDialog', () => {
  const base = { title: 'Excluir rotina?', confirmLabel: 'Excluir', onConfirm: jest.fn(), onCancel: jest.fn() };

  it('invisível não renderiza', async () => {
    await render(<ConfirmDialog {...base} visible={false} />);
    expect(screen.queryByText('Excluir rotina?')).toBeNull();
  });

  it('confirma, cancela e oferece ação secundária', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const onSecondary = jest.fn();
    await render(
      <ConfirmDialog {...base} visible message="Não dá para desfazer." onConfirm={onConfirm} onCancel={onCancel} secondaryLabel="Outra" onSecondary={onSecondary} />,
    );
    expect(screen.getByText('Não dá para desfazer.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Excluir'));
    await fireEvent.press(screen.getByText('Outra'));
    await fireEvent.press(screen.getByText('Cancelar'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('campos, chip e estado vazio', () => {
  it('NumericField repassa o texto digitado', async () => {
    const onChangeText = jest.fn();
    await render(<NumericField value="" onChangeText={onChangeText} placeholder="80" accessibilityLabel="Peso" kind="decimal" />);
    const input = screen.getByLabelText('Peso');
    expect(input.props.placeholder).toBe('80');
    await fireEvent.changeText(input, '82,5');
    expect(onChangeText).toHaveBeenCalledWith('82,5');
  });

  it('TextField mostra rótulo e erro', async () => {
    await render(<TextField label="Nome" error="Obrigatório" value="" onChangeText={() => undefined} accessibilityLabel="Nome da rotina" />);
    expect(screen.getByText('Nome')).toBeTruthy();
    expect(screen.getByText('Obrigatório')).toBeTruthy();
  });

  it('Chip informa a seleção', async () => {
    const onPress = jest.fn();
    await render(<Chip label="Peito" selected onPress={onPress} />);
    const chip = screen.getByLabelText('Peito');
    expect(chip.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it('EmptyState com ação', async () => {
    const onAction = jest.fn();
    await render(<EmptyState icon="clipboard-outline" title="Nada aqui" message="Crie algo." actionLabel="Criar" onAction={onAction} />);
    await fireEvent.press(screen.getByText('Criar'));
    expect(onAction).toHaveBeenCalled();
  });
});

describe('acessibilidade', () => {
  it('alvos de toque pequenos ganham hitSlop', async () => {
    await render(
      <>
        <Button label="Pequeno" size="sm" onPress={() => undefined} />
        <Button label="Normal" onPress={() => undefined} />
        <Chip label="Peito" selected={false} onPress={() => undefined} />
        <NumericField value="" onChangeText={() => undefined} accessibilityLabel="Reps" kind="integer" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Pequeno' }).props.hitSlop).toBe(6);
    expect(screen.getByRole('button', { name: 'Normal' }).props.hitSlop).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Peito' }).props.hitSlop).toBe(8);
    expect(screen.getByLabelText('Reps').props.hitSlop).toBe(4);
  });

  it('TextField usa o rótulo como accessibilityLabel, salvo se informado', async () => {
    await render(
      <>
        <TextField label="Nome" value="" />
        <TextField label="E-mail" accessibilityLabel="Seu e-mail" value="" />
      </>,
    );
    expect(screen.getByLabelText('Nome')).toBeTruthy();
    expect(screen.getByLabelText('Seu e-mail')).toBeTruthy();
    expect(screen.queryByLabelText('E-mail')).toBeNull();
  });

  it('ConfirmDialog é modal para leitores de tela', async () => {
    await render(<ConfirmDialog visible title="Apagar?" confirmLabel="Apagar" onConfirm={() => undefined} onCancel={() => undefined} />);
    // O contêiner com role="alert" não é `accessible`, então `getByRole` não o encontra: sobe do título.
    const sheet = screen.getByText('Apagar?').parent;
    expect(sheet?.props.accessibilityRole).toBe('alert');
    expect(sheet?.props.accessibilityViewIsModal).toBe(true);
  });
});
