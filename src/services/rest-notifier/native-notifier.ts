import { REST_CONTENT, type RestNotifier } from './types';

export const REST_NOTIFICATION_ID = 'rest-timer';
export const REST_CHANNEL_ID = 'rest-timer';

/** O que o núcleo precisa do expo-notifications (injetado para ser testável). */
export interface NativeNotificationsApi {
  getPermissions(): Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestPermissions(): Promise<{ granted: boolean }>;
  /** Só Android: cria/atualiza o canal (no Android 8+, som e vibração são do canal). */
  ensureChannel(id: string, name: string): Promise<void>;
  scheduleAt(identifier: string, date: Date, content: { title: string; body: string }): Promise<void>;
  cancel(identifier: string): Promise<void>;
}

export interface NativeNotifierOptions {
  isAndroid: boolean;
  now?: () => Date;
  log?: (message: string, error?: unknown) => void;
}

export function createNativeRestNotifier(api: NativeNotificationsApi, opts: NativeNotifierOptions): RestNotifier {
  const now = opts.now ?? (() => new Date());
  const log = opts.log ?? ((message, error) => console.warn(message, error));
  let permission: Promise<boolean> | null = null;

  /** Canal e permissão, uma vez por sessão do app (pede no primeiro descanso, não na abertura). */
  const ensurePermission = (): Promise<boolean> => {
    permission ??= (async () => {
      if (opts.isAndroid) await api.ensureChannel(REST_CHANNEL_ID, 'Descanso');
      const current = await api.getPermissions();
      if (current.granted) return true;
      if (!current.canAskAgain) return false;
      return (await api.requestPermissions()).granted;
    })().catch((e: unknown) => {
      log('[rest] falha ao preparar notificações', e);
      permission = null;
      return false;
    });
    return permission;
  };

  const cancel = async () => {
    try {
      await api.cancel(REST_NOTIFICATION_ID);
    } catch (e) {
      log('[rest] falha ao cancelar a notificação', e);
    }
  };

  return {
    // No nativo não há política de gesto: canal e permissão ficam para o primeiro `schedule`.
    prepare() {},
    async schedule(endsAt) {
      await cancel();
      const date = new Date(endsAt);
      if (!(date.getTime() > now().getTime())) return;
      if (!(await ensurePermission())) return;
      try {
        await api.scheduleAt(REST_NOTIFICATION_ID, date, REST_CONTENT);
      } catch (e) {
        log('[rest] falha ao agendar a notificação', e);
      }
    },
    cancel,
  };
}
