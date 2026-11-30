import { fireEvent, render, screen } from '@testing-library/react-native';
import { ChangePasswordCard } from '@/features/profile/ChangePasswordCard';

describe('ChangePasswordCard', () => {
  it('valida, salva e limpa', async () => {
    const onChange = jest.fn(async () => ({ ok: true as const }));
    await render(<ChangePasswordCard onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'outra123');
    await fireEvent.press(screen.getByText('Alterar senha'));
    expect(await screen.findByText('As senhas não conferem')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    await fireEvent.press(screen.getByText('Alterar senha'));
    expect(await screen.findByText('Senha alterada.')).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith('segredo1');
    expect(screen.getByLabelText('Nova senha').props.value).toBe('');
  });

  it('mostra o erro', async () => {
    const onChange = jest.fn(async () => ({ ok: false as const, message: 'A nova senha precisa ser diferente da atual' }));
    await render(<ChangePasswordCard onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    await fireEvent.press(screen.getByText('Alterar senha'));
    expect(await screen.findByText('A nova senha precisa ser diferente da atual')).toBeTruthy();
  });
});
