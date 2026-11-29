import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { colors } from '@/ui/theme';

export default function NewExerciseScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <NewExerciseView onCancel={close} onCreated={(id) => router.replace({ pathname: '/exercise/[id]', params: { id } })} />
    </SafeAreaView>
  );
}
