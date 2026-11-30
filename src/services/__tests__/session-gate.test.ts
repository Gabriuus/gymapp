import { createSessionGate } from '@/services/session-gate';

describe('createSessionGate', () => {
  it('sem hold, publica na hora', () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    gate.push(1);
    expect(published).toEqual([1]);
  });

  it('durante o hold guarda e no fim publica só o último', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    const value = await gate.hold(async () => {
      gate.push(1);
      gate.push(2);
      expect(published).toEqual([]);
      return 'ok';
    });
    expect(value).toBe('ok');
    expect(published).toEqual([2]);
  });

  it('sem estado novo, não publica; holds aninhados liberam no último', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    await gate.hold(async () => undefined);
    expect(published).toEqual([]);
    await gate.hold(async () => {
      await gate.hold(async () => gate.push(3));
      expect(published).toEqual([]);
    });
    expect(published).toEqual([3]);
  });

  it('com erro, libera e repassa o erro', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    await expect(
      gate.hold(async () => {
        gate.push(4);
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(published).toEqual([4]);
    gate.push(5);
    expect(published).toEqual([4, 5]);
  });
});
