import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PeopleView } from '@/features/social/PeopleView';
import { colors } from '@/ui/theme';

export default function PeopleScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <PeopleView onClose={close} onOpenPerson={(id) => router.push({ pathname: '/social/person/[id]', params: { id } })} />
    </SafeAreaView>
  );
}
