import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DataContextProvider, useData, type DataState } from '@/data/DataContext';
import { createMemoryRepos } from '@/data/memory';
import type { Repos } from '@/data/repositories/types';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export interface StudentInfo {
  studentId: string;
  name: string;
  /** Id do treinador (usuário atual). */
  coachId: string;
  /** Busca a cópia online de novo. */
  reload: () => void;
}

const StudentContext = createContext<StudentInfo | null>(null);

export function useStudent(): StudentInfo {
  const value = useContext(StudentContext);
  if (!value) throw new Error('useStudent fora de StudentDataProvider');
  return value;
}

export interface StudentDataProviderProps {
  studentId: string;
  name: string;
  coachId: string;
  children: ReactNode;
}

/**
 * Dados de um aluno, lidos online (spec §13) e servidos às telas existentes como repositórios em
 * memória, em modo somente leitura. Só as rotinas gravam, e pelas RPCs do treinador.
 */
export function StudentDataProvider({ studentId, name, coachId, children }: StudentDataProviderProps) {
  const parent = useData();
  const api = useOnlineApi();
  const [state, setState] = useState<{ repos: Repos } | { error: string } | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let alive = true;
    setState(null);
    void (async () => {
      try {
        const [data, profile] = await Promise.all([api.fetchStudentData(studentId), parent.repos.profile.get()]);
        const mem = createMemoryRepos({
          userId: studentId,
          seedExercises: data.exercises,
          seedRoutines: data.routines,
          seedWorkouts: data.workouts,
          routineCoaches: data.routineCoaches,
          profile,
        });
        const mine = new Set<string>();
        const repos: Repos = {
          ...mem,
          routines: {
            ...mem.routines,
            async coachOf(id) {
              return mine.has(id) ? coachId : mem.routines.coachOf(id);
            },
            async save(detail) {
              await api.coachSaveRoutine(studentId, detail);
              mine.add(detail.id);
              await mem.routines.save(detail);
            },
            async delete(id) {
              await api.coachDeleteRoutine(id);
              mine.delete(id);
              await mem.routines.delete(id);
            },
          },
        };
        if (alive) setState({ repos });
      } catch (e) {
        if (alive) setState({ error: onlineErrorMessage(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, parent.repos, studentId, coachId, version]);

  if (state === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if ('error' in state) {
    return <EmptyState icon="cloud-offline-outline" title="Não foi possível carregar o aluno" message={state.error} actionLabel="Tentar de novo" onAction={reload} />;
  }
  const value: DataState = { ...parent, repos: state.repos, readOnly: true };
  return (
    <StudentContext.Provider value={{ studentId, name, coachId, reload }}>
      <DataContextProvider value={value}>{children}</DataContextProvider>
    </StudentContext.Provider>
  );
}
