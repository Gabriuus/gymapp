import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonView } from '@/features/social/PersonView';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useSession();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/feed'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <PersonView
        userId={id}
        currentUserId={user?.id}
        onClose={close}
        onOpenWorkout={(workoutId, author) => router.push({ pathname: '/social/workout/[id]', params: { id: workoutId, author } })}
      />
    </SafeAreaView>
  );
}
