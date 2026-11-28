import { fireEvent, render, screen } from '@testing-library/react-native';
import { RestBar } from '@/features/workout/components/RestBar';

const at = (iso: string) => () => new Date(iso);

describe('RestBar', () => {
  it('mostra o tempo restante e os controles', async () => {
    const onAdjust = jest.fn();
    const onSkip = jest.fn();
    await render(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:00:00.000Z')} onAdjust={onAdjust} onSkip={onSkip} onExpired={jest.fn()} />,
    );
    expect(screen.getByText('1:30')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Menos 15 segundos'));
    await fireEvent.press(screen.getByLabelText('Mais 15 segundos'));
    await fireEvent.press(screen.getByLabelText('Pular descanso'));
    expect(onAdjust.mock.calls).toEqual([[-15], [15]]);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('avisa uma vez quando chega a zero', async () => {
    const onExpired = jest.fn();
    const view = await render(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:01:31.000Z')} onAdjust={jest.fn()} onSkip={jest.fn()} onExpired={onExpired} />,
    );
    expect(screen.getByText('0:00')).toBeTruthy();
    await view.rerender(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:01:32.000Z')} onAdjust={jest.fn()} onSkip={jest.fn()} onExpired={onExpired} />,
    );
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onExpired).toHaveBeenCalledWith('2026-11-28T10:01:30.000Z');
  });
});
