import { createWebRestNotifier, type WebNotifierEnv, type WebPermission } from '@/services/rest-notifier/web-notifier';

function fakeEnv(initial: WebPermission, afterRequest: WebPermission = 'granted') {
  let permission = initial;
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextHandle = 1;
  const events: string[] = [];
  const env: WebNotifierEnv = {
    now: () => new Date('2026-11-28T10:00:00.000Z').getTime(),
    setTimer: (fn, ms) => {
      const handle = nextHandle++;
      timers.set(handle, { fn, ms });
      return handle;
    },
    clearTimer: (handle) => void timers.delete(handle as number),
    permission: () => permission,
    requestPermission: async () => {
      events.push('request');
      permission = afterRequest;
      return permission;
    },
    notify: (title) => void events.push(`notify ${title}`),
    unlockAudio: () => void events.push('unlock'),
    beep: () => void events.push('beep'),
  };
  const fire = () => {
    for (const [handle, t] of [...timers]) {
      timers.delete(handle);
      t.fn();
    }
  };
  return { env, timers, events, fire };
}

describe('createWebRestNotifier', () => {
  it('agenda no tempo certo, avisa com som e notificação e pede permissão uma vez', async () => {
    const { env, timers, events, fire } = fakeEnv('default');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    expect([...timers.values()].map((t) => t.ms)).toEqual([90000]);
    expect(events).toEqual(['unlock', 'request']);
    fire();
    expect(events).toEqual(['unlock', 'request', 'beep', 'notify Descanso terminado']);
    await notifier.schedule('2026-11-28T10:02:00.000Z');
    expect(events.filter((e) => e === 'request')).toHaveLength(1);
  });

  it('substitui o timer anterior e cancel desarma', async () => {
    const { env, timers } = fakeEnv('granted');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    await notifier.schedule('2026-11-28T10:01:45.000Z');
    expect([...timers.values()].map((t) => t.ms)).toEqual([105000]);
    await notifier.cancel();
    expect(timers.size).toBe(0);
  });

  it('sem permissão só toca o som; fim no passado não agenda', async () => {
    const { env, events, timers, fire } = fakeEnv('denied');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T09:59:00.000Z');
    expect(timers.size).toBe(0);
    await notifier.schedule('2026-11-28T10:00:10.000Z');
    fire();
    expect(events).toEqual(['unlock', 'unlock', 'beep']);
  });

  it('prepare: no toque, destrava o áudio e pede permissão (sem esperar), uma vez só', async () => {
    let resolve: (p: WebPermission) => void = () => undefined;
    const { env, events } = fakeEnv('default');
    env.requestPermission = () => {
      events.push('request');
      return new Promise<WebPermission>((r) => {
        resolve = r;
      });
    };
    const notifier = createWebRestNotifier(env);
    const result: unknown = notifier.prepare();
    expect(result).toBeUndefined();
    expect(events).toEqual(['unlock', 'request']);
    resolve('granted');
    notifier.prepare();
    await notifier.schedule('2026-11-28T10:01:00.000Z');
    expect(events.filter((e) => e === 'request')).toHaveLength(1);
  });

  it('prepare com permissão já decidida só destrava o áudio', () => {
    const { env, events } = fakeEnv('denied');
    createWebRestNotifier(env).prepare();
    expect(events).toEqual(['unlock']);
  });
});
