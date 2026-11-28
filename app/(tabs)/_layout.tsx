import { Tabs } from 'expo-router';
import { DataProvider } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

export default function TabsLayout() {
  const { user } = useSession();
  // O guarda do layout raiz já garante sessão; isto só cobre o instante da troca de rota no logout.
  if (!user) return null;
  return (
    <DataProvider key={user.id} userId={user.id}>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.surfaceAlt },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Treino' }} />
        <Tabs.Screen name="history" options={{ title: 'Histórico' }} />
        <Tabs.Screen name="exercises" options={{ title: 'Exercícios' }} />
        <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
      </Tabs>
    </DataProvider>
  );
}
