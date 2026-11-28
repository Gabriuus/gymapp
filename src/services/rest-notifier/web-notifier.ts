import { REST_CONTENT, type RestNotifier } from './types';

export type WebPermission = 'granted' | 'denied' | 'default' | 'unsupported';

/** O que o núcleo precisa do navegador (injetado para ser testável). */
export interface WebNotifierEnv {
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  permission(): WebPermission;
  requestPermission(): Promise<WebPermission>;
  notify(title: string, body: string): void;
  /** Cria/retoma o AudioContext durante o toque do usuário (política de autoplay). */
  unlockAudio(): void;
  beep(): void;
}

/**
 * Web: timer em memória + som + notificação do navegador (se permitida). Com a aba em segundo plano
 * o navegador pode atrasar o timer: limitação aceita (spec §8 e §12). O tempo na tela vem sempre de
 * `rest_ends_at`, então a contagem continua certa ao voltar para a aba ou recarregar.
 */
export function createWebRestNotifier(env: WebNotifierEnv): RestNotifier {
  let handle: unknown = null;
  let asked = false;

  const clear = () => {
    if (handle === null) return;
    env.clearTimer(handle);
    handle = null;
  };

  return {
    async schedule(endsAt) {
      clear();
      env.unlockAudio();
      const ms = new Date(endsAt).getTime() - env.now();
      if (!(ms > 0)) return;
      handle = env.setTimer(() => {
        handle = null;
        env.beep();
        if (env.permission() === 'granted') env.notify(REST_CONTENT.title, REST_CONTENT.body);
      }, ms);
      if (!asked && env.permission() === 'default') {
        asked = true;
        await env.requestPermission().catch(() => 'denied');
      }
    },
    async cancel() {
      clear();
    },
  };
}
