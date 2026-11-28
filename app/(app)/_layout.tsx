import { Stack } from 'expo-router';
import { DataProvider } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { RestNotifierProvider } from '@/services/rest-notifier/RestNotifierProvider';
import { colors } from '@/ui/theme';

/**
 * Tudo que precisa de dados mora aqui dentro: as abas e as telas cheias (treino, resumo, rotina).
 * Um único DataProvider por usuário; trocar de conta remonta (`key`) e abre outro arquivo.
 * O notificador do descanso fica dentro do DataProvider: trocar de conta também o recria.
 */
export default function AppLayout() {
  const { user } = useSession();
  // O guarda do layout raiz já garante sessão; isto só cobre o instante da troca de rota no logout.
  if (!user) return null;
  return (
    <DataProvider key={user.id} userId={user.id}>
      <RestNotifierProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </RestNotifierProvider>
    </DataProvider>
  );
}
