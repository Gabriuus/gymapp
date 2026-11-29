import { useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { InvitesView } from '@/features/admin/InvitesView';
import { baseUrl } from '@/services/base-url';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function InvitesScreen() {
  const router = useRouter();
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  // O link do convite inclui o caminho-base (ex.: /gymapp no GitHub Pages).
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin + baseUrl() : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {role === 'admin' ? <InvitesView onClose={close} origin={origin} /> : <EmptyState icon="lock-closed-outline" title="Só para admin" actionLabel="Voltar" onAction={close} />}
    </SafeAreaView>
  );
}
