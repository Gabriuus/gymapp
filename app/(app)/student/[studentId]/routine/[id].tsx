import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function StudentRoutineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { coachId } = useStudent();
  const routine = useLiveQuery((r) => r.routines.get(id), [id]);
  const coach = useLiveQuery((r) => r.routines.coachOf(id), [id]).data;
  const [initial, setInitial] = useState<RoutineDetail | null>(null);
  useEffect(() => {
    if (initial === null && routine.data) setInitial(routine.data);
  }, [routine.data, initial]);
  const close = () => router.back();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {coach !== undefined && coach !== coachId && routine.data ? (
        <EmptyState icon="lock-closed-outline" title="Rotina do aluno" message="Só o aluno edita esta rotina." actionLabel="Voltar" onAction={close} />
      ) : initial && coach === coachId ? (
        <RoutineEditor key={initial.id} initial={initial} isNew={false} onSaved={close} onCancel={close} onDeleted={close} />
      ) : routine.data === null ? (
        <EmptyState icon="alert-circle-outline" title="Rotina não encontrada" actionLabel="Voltar" onAction={close} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </SafeAreaView>
  );
}
