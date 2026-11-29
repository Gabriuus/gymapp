import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { SuggestionsView } from '@/features/admin/SuggestionsView';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function SuggestionsScreen() {
  const router = useRouter();
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {role === 'admin' ? <SuggestionsView onClose={close} /> : <EmptyState icon="lock-closed-outline" title="Só para admin" actionLabel="Voltar" onAction={close} />}
    </SafeAreaView>
  );
}
