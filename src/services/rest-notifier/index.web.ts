import type { RestNotifier } from './types';
import { createWebRestNotifier, type WebPermission } from './web-notifier';

type AudioContextCtor = typeof AudioContext;

export function createRestNotifier(): RestNotifier {
  const hasNotification = typeof window !== 'undefined' && 'Notification' in window;
  let audio: AudioContext | null = null;

  return createWebRestNotifier({
    now: () => Date.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
    permission: () => (hasNotification ? (Notification.permission as WebPermission) : 'unsupported'),
    requestPermission: async () => (hasNotification ? ((await Notification.requestPermission()) as WebPermission) : 'unsupported'),
    notify: (title, body) => {
      try {
        new Notification(title, { body, tag: 'rest-timer' });
      } catch {
        // Chrome no Android só aceita notificação via service worker: fica só o som.
      }
    },
    unlockAudio: () => {
      const Ctor: AudioContextCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) return;
      audio ??= new Ctor();
      if (audio.state === 'suspended') void audio.resume();
    },
    beep: () => {
      if (!audio) return;
      const start = audio.currentTime;
      for (const offset of [0, 0.3]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.4, start + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.25);
        osc.connect(gain).connect(audio.destination);
        osc.start(start + offset);
        osc.stop(start + offset + 0.26);
      }
    },
  });
}
