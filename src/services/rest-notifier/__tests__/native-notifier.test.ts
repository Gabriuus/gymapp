import { createNativeRestNotifier, REST_CHANNEL_ID, REST_NOTIFICATION_ID, type NativeNotificationsApi } from '@/services/rest-notifier/native-notifier';

const NOW = new Date('2026-11-28T10:00:00.000Z');

function fakeApi(permission: { granted: boolean; canAskAgain: boolean }, grantOnRequest = true) {
  const calls: string[] = [];
  const api: NativeNotificationsApi = {
    getPermissions: async () => {
      calls.push('getPermissions');
      return permission;
    },
    requestPermissions: async () => {
      calls.push('requestPermissions');
      return { granted: grantOnRequest };
    },
    ensureChannel: async (id) => void calls.push(`channel ${id}`),
    scheduleAt: async (id, date) => void calls.push(`schedule ${id} ${date.toISOString()}`),
    cancel: async (id) => void calls.push(`cancel ${id}`),
  };
  return { api, calls };
}

const opts = (isAndroid: boolean) => ({ isAndroid, now: () => NOW, log: () => undefined });

describe('createNativeRestNotifier', () => {
  it('Android: cria o canal, usa a permissão concedida e agenda com id fixo', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    const notifier = createNativeRestNotifier(api, opts(true));
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    await notifier.schedule('2026-11-28T10:02:00.000Z');
    expect(calls).toEqual([
      `cancel ${REST_NOTIFICATION_ID}`,
      `channel ${REST_CHANNEL_ID}`,
      'getPermissions',
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:01:30.000Z`,
      `cancel ${REST_NOTIFICATION_ID}`,
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:02:00.000Z`,
    ]);
  });

  it('iOS: sem canal; pede permissão quando pode', async () => {
    const { api, calls } = fakeApi({ granted: false, canAskAgain: true });
    await createNativeRestNotifier(api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(calls).toEqual([
      `cancel ${REST_NOTIFICATION_ID}`,
      'getPermissions',
      'requestPermissions',
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:01:30.000Z`,
    ]);
  });

  it('sem permissão não agenda', async () => {
    const denied = fakeApi({ granted: false, canAskAgain: false });
    await createNativeRestNotifier(denied.api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(denied.calls.some((c) => c.startsWith('schedule'))).toBe(false);
    expect(denied.calls).not.toContain('requestPermissions');

    const refused = fakeApi({ granted: false, canAskAgain: true }, false);
    await createNativeRestNotifier(refused.api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(refused.calls.some((c) => c.startsWith('schedule'))).toBe(false);
  });

  it('fim no passado só cancela', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    await createNativeRestNotifier(api, opts(false)).schedule('2026-11-28T09:59:59.000Z');
    expect(calls).toEqual([`cancel ${REST_NOTIFICATION_ID}`]);
  });

  it('cancel desarma e erros não propagam', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    const notifier = createNativeRestNotifier({ ...api, scheduleAt: async () => { throw new Error('falhou'); } }, opts(false));
    await expect(notifier.schedule('2026-11-28T10:01:30.000Z')).resolves.toBeUndefined();
    await notifier.cancel();
    expect(calls[calls.length - 1]).toBe(`cancel ${REST_NOTIFICATION_ID}`);
  });

  it('prepare não faz nada (a permissão é pedida no schedule)', () => {
    const { api, calls } = fakeApi({ granted: false, canAskAgain: true });
    createNativeRestNotifier(api, opts(false)).prepare();
    expect(calls).toEqual([]);
  });
});
