import { act, renderHook } from '@testing-library/react-native';
import { useNow } from '@/ui/useNow';

describe('useNow', () => {
  afterEach(() => jest.useRealTimers());

  it('avança a cada intervalo', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-28T10:00:00.000Z') });
    const { result } = await renderHook(() => useNow(1000));
    expect(result.current.toISOString()).toBe('2026-11-28T10:00:00.000Z');
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current.toISOString()).toBe('2026-11-28T10:00:03.000Z');
  });

  it('desligado não cria timer', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-28T10:00:00.000Z') });
    // RNTL v14 (render assíncrono) deixa timers próprios pendentes; por isso olhamos o setInterval, não getTimerCount().
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    await renderHook(() => useNow(1000, false));
    expect(setIntervalSpy).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });
});
