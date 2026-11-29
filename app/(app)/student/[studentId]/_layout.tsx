import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StudentDataProvider } from '@/features/trainer/StudentDataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

/** Tudo em /student/[studentId]/… lê a cópia online do aluno (DataContext próprio, somente leitura). */
export default function StudentLayout() {
  const { studentId, name } = useLocalSearchParams<{ studentId: string; name?: string }>();
  // O nome só vem na URL da primeira tela; guarda para as telas internas.
  const [label] = useState(typeof name === 'string' && name ? name : 'Aluno');
  const { user } = useSession();
  if (!user) return null;
  return (
    <StudentDataProvider key={studentId} studentId={studentId} name={label} coachId={user.id}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </StudentDataProvider>
  );
}
