import { fireEvent, render, screen } from '@testing-library/react-native';
import { ConfirmEmailView } from '@/features/auth/ConfirmEmailView';

describe('ConfirmEmailView', () => {
  it('valida, confirma e mostra erro', async () => {
    const confirm = jest.fn(async () => ({ ok: false as const, message: 'Código inválido ou expirado' }));
    await render(<ConfirmEmailView email="ana@exemplo.com" confirm={confirm} resend={jest.fn()} onBack={jest.fn()} />);
    expect(screen.getByText('Enviamos um código para ana@exemplo.com.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Código'), '12');
    await fireEvent.press(screen.getByText('Confirmar'));
    expect(await screen.findByText('Informe o código de 6 dígitos do email')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Código'), '654321');
    await fireEvent.press(screen.getByText('Confirmar'));
    expect(await screen.findByText('Código inválido ou expirado')).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith('ana@exemplo.com', '654321');
  });

  it('reenvia e volta', async () => {
    const resend = jest.fn(async () => ({ ok: true as const }));
    const onBack = jest.fn();
    await render(<ConfirmEmailView email="ana@exemplo.com" confirm={jest.fn()} resend={resend} onBack={onBack} />);
    await fireEvent.press(screen.getByText('Reenviar código'));
    expect(await screen.findByText('Código reenviado.')).toBeTruthy();
    expect(resend).toHaveBeenCalledWith('ana@exemplo.com');
    await fireEvent.press(screen.getByText('Voltar'));
    expect(onBack).toHaveBeenCalled();
  });
});
