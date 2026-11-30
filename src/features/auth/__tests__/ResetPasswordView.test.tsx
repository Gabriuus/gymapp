import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ResetPasswordView } from '@/features/auth/ResetPasswordView';

const ok = { ok: true } as const;

async function setup(over: Partial<{ requestCode: jest.Mock; reset: jest.Mock }> = {}) {
  const requestCode = over.requestCode ?? jest.fn(async () => ok);
  const reset = over.reset ?? jest.fn(async () => ok);
  const onDone = jest.fn();
  await render(<ResetPasswordView initialEmail="" requestCode={requestCode} reset={reset} onDone={onDone} onBack={jest.fn()} />);
  return { requestCode, reset, onDone };
}

async function goToStep2() {
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ana@exemplo.com');
  await fireEvent.press(screen.getByText('Enviar código'));
  await screen.findByText('Enviamos um código para ana@exemplo.com.');
}

describe('ResetPasswordView', () => {
  it('valida o email antes de pedir o código', async () => {
    const { requestCode } = await setup();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'ana');
    await fireEvent.press(screen.getByText('Enviar código'));
    expect(await screen.findByText('Email inválido')).toBeTruthy();
    expect(requestCode).not.toHaveBeenCalled();
  });

  it('pede o código, valida e troca a senha', async () => {
    const { requestCode, reset, onDone } = await setup();
    await goToStep2();
    expect(requestCode).toHaveBeenCalledWith('ana@exemplo.com');

    await fireEvent.changeText(screen.getByLabelText('Código'), '12345');
    await fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(await screen.findByText('Informe o código de 6 dígitos do email')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Código'), '123 456');
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo2');
    await fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(await screen.findByText('As senhas não conferem')).toBeTruthy();
    expect(reset).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    await fireEvent.press(screen.getByText('Salvar nova senha'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(reset).toHaveBeenCalledWith('ana@exemplo.com', '123 456', 'segredo1');
  });

  it('mostra o erro do Supabase e permite reenviar ou trocar o email', async () => {
    const reset = jest.fn(async () => ({ ok: false as const, message: 'Código inválido ou expirado' }));
    const { requestCode, onDone } = await setup({ reset });
    await goToStep2();
    await fireEvent.changeText(screen.getByLabelText('Código'), '123456');
    await fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    await fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(await screen.findByText('Código inválido ou expirado')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Reenviar código'));
    expect(await screen.findByText('Código reenviado.')).toBeTruthy();
    expect(requestCode).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByText('Usar outro email'));
    expect(await screen.findByText('Enviar código')).toBeTruthy();
  });
});
