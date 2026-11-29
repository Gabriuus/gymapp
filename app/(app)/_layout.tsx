import { Stack } from 'expo-router';
import { useMemo } from 'react';
import { DataProvider } from '@/data/DataProvider';
import { supabaseOnlineApi } from '@/services/online-api';
import { OnlineApiContext } from '@/services/OnlineApiContext';
import { useSession } from '@/services/SessionProvider';
import { RestNotifierProvider } from '@/services/rest-notifier/RestNotifierProvider';
import { supabase } from '@/services/supabase';
import { colors } from '@/ui/theme';

/**
 * Tudo que precisa de dados mora aqui dentro: as abas e as telas cheias (treino, resumo, rotina).
 * Um único DataProvider por usuário; trocar de conta remonta (`key`) e abre outro arquivo.
 * O notificador do descanso fica dentro do DataProvider: trocar de conta também o recria.
 * Convites e sugestões (spec §13) não sincronizam: vão direto ao Supabase pela OnlineApi.
 */
export default function AppLayout() {
  const { user } = useSession();
  const online = useMemo(() => supabaseOnlineApi(supabase), []);
  // O guarda do layout raiz já garante sessão; isto só cobre o instante da troca de rota no logout.
  if (!user) return null;
  return (
    <DataProvider key={user.id} userId={user.id}>
      <OnlineApiContext.Provider value={online}>
        <RestNotifierProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="(tabs)" />
          </Stack>
        </RestNotifierProvider>
      </OnlineApiContext.Provider>
    </DataProvider>
  );
}
