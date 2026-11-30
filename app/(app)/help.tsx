import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HelpView } from '@/features/help/HelpView';
import { colors } from '@/ui/theme';

export default function HelpScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <HelpView onClose={close} />
    </SafeAreaView>
  );
}
