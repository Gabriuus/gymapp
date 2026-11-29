import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useWindowDimensions, type ColorValue } from 'react-native';
import type { IconName } from '@/ui/components';
import { colors, fonts } from '@/ui/theme';

// `tabBarIcon` recebe `color: ColorValue` (types.d.ts das abas do expo-router); declarar `string`
// aqui quebra o `tsc` (parâmetro de função é contravariante com strictFunctionTypes). Já o Ionicons
// aceita `string | OpaqueColorValue` (sem `null`), daí o `as string` no repasse.
function tabIcon(outline: IconName, filled: IconName) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? filled : outline} size={size} color={color as string} />;
  };
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  // Spec §6: na web larga, as abas viram barra lateral.
  const wide = width >= 1024;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 20 },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.surfaceAlt, borderRightColor: colors.surfaceAlt },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Treino', tabBarIcon: tabIcon('barbell-outline', 'barbell') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: tabIcon('newspaper-outline', 'newspaper') }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico', tabBarIcon: tabIcon('time-outline', 'time') }} />
      <Tabs.Screen name="exercises" options={{ title: 'Exercícios', tabBarIcon: tabIcon('list-outline', 'list') }} />
      <Tabs.Screen name="trainer" options={{ title: 'Trainer', tabBarIcon: tabIcon('people-outline', 'people') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
