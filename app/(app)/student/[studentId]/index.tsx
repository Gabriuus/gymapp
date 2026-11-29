import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StudentView } from '@/features/trainer/StudentView';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { colors } from '@/ui/theme';

export default function StudentScreen() {
  const router = useRouter();
  const { studentId } = useStudent();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/trainer'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <StudentView
        onClose={close}
        onOpenHistory={() => router.push({ pathname: '/student/[studentId]/history', params: { studentId } })}
        onOpenExercise={(id) => router.push({ pathname: '/student/[studentId]/exercise/[id]', params: { studentId, id } })}
        onEditRoutine={(id) => router.push({ pathname: '/student/[studentId]/routine/[id]', params: { studentId, id } })}
        onNewRoutine={() => router.push({ pathname: '/student/[studentId]/routine/new', params: { studentId } })}
      />
    </SafeAreaView>
  );
}
