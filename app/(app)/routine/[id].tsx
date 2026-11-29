import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function EditRoutineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const routine = useLiveQuery((r) => r.routines.get(id), [id]);
  const coach = useLiveQuery((r) => r.routines.coachOf(id), [id]).data;
  // O editor trabalha sobre um rascunho: congela a primeira leitura (mudanças vindas do sync
  // durante a edição não sobrescrevem o que o usuário está digitando).
  const [initial, setInitial] = useState<RoutineDetail | null>(null);
  useEffect(() => {
    if (initial === null && routine.data) setInitial(routine.data);
  }, [routine.data, initial]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {coach ? (
        <EmptyState icon="lock-closed-outline" title="Rotina do treinador" message="Só o treinador edita esta rotina." actionLabel="Voltar" onAction={close} />
      ) : initial && coach === null ? (
        <RoutineEditor key={initial.id} initial={initial} isNew={false} onSaved={close} onCancel={close} onDeleted={close} />
      ) : routine.data === null ? (
        <EmptyState icon="alert-circle-outline" title="Rotina não encontrada" message="Ela pode ter sido excluída." actionLabel="Voltar" onAction={close} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </SafeAreaView>
  );
}
