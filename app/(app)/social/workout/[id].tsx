import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SocialWorkoutView } from '@/features/social/SocialWorkoutView';
import { colors } from '@/ui/theme';

export default function SocialWorkoutScreen() {
  const { id, author } = useLocalSearchParams<{ id: string; author?: string }>();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/feed'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <SocialWorkoutView workoutId={id} authorName={typeof author === 'string' && author ? author : 'Treino'} onClose={close} />
    </SafeAreaView>
  );
}
