import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { createNativeRestNotifier, REST_CHANNEL_ID } from './native-notifier';
import type { RestNotifier } from './types';

// Com o app aberto, mostra a notificação e toca o som também (a contagem na tela já avisa,
// mas o celular costuma estar no bolso ou na mesa).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function createRestNotifier(): RestNotifier {
  return createNativeRestNotifier(
    {
      async getPermissions() {
        const p = await Notifications.getPermissionsAsync();
        return { granted: p.granted, canAskAgain: p.canAskAgain };
      },
      async requestPermissions() {
        return { granted: (await Notifications.requestPermissionsAsync()).granted };
      },
      async ensureChannel(id, name) {
        await Notifications.setNotificationChannelAsync(id, {
          name,
          importance: Notifications.AndroidImportance.MAX,
          sound: 'default',
          enableVibrate: true,
          vibrationPattern: [0, 400, 200, 400],
        });
      },
      async scheduleAt(identifier, date, content) {
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: { title: content.title, body: content.body, sound: 'default' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: REST_CHANNEL_ID },
        });
      },
      async cancel(identifier) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      },
    },
    { isAndroid: Platform.OS === 'android' },
  );
}
