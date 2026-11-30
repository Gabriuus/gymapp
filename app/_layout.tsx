import '@azure/core-asynciterator-polyfill';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { baseUrl } from '@/services/base-url';
import { setupPwa } from '@/services/pwa';
import { SessionProvider, useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

function RootNavigator() {
  const { user, loading } = useSession();
  if (loading) return <Splash />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="reset-password" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    // Spec §14: app web instalável. Só na web; o service worker só em produção.
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      setupPwa({ doc: document, nav: navigator, base: baseUrl(), production: !__DEV__ });
    }
  }, []);
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  // Com erro na fonte, segue com a fonte do sistema (o texto continua legível).
  if (!fontsLoaded && !fontError) return <Splash />;
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </SessionProvider>
  );
}
