import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { emptyRoutine } from '@/features/routines/routine-draft';
import { appNewId } from '@/services/ids';
import { colors } from '@/ui/theme';

export default function StudentNewRoutineScreen() {
  const router = useRouter();
  const [initial] = useState(() => emptyRoutine(appNewId()));
  const close = () => router.back();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <RoutineEditor initial={initial} isNew onSaved={close} onCancel={close} onDeleted={close} />
    </SafeAreaView>
  );
}
