import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { StudentDataProvider } from '@/features/trainer/StudentDataProvider';
import { StudentView } from '@/features/trainer/StudentView';
import { useData } from '@/data/DataContext';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';
import { Button } from '@/ui/components';

const props = { onClose: jest.fn(), onOpenHistory: jest.fn(), onOpenExercise: jest.fn(), onEditRoutine: jest.fn(), onNewRoutine: jest.fn() };

function withStudent() {
  const online = createFakeOnlineApi();
  online.students = {
    stu: {
      exercises: GLOBAL_EXERCISES,
      routines: [coachedRoutine('r1', 'Push'), { ...coachedRoutine('r2', 'Legs'), position: 1 }],
      routineCoaches: { r1: 'me' },
      workouts: [],
    },
  };
  return online;
}

/** Salva uma rotina pelos repositórios do provider, como o RoutineEditor faria. */
function SaveProbe() {
  const { repos } = useData();
  return (
    <>
      <StudentView {...props} />
      <Button label="Salvar teste" onPress={() => void repos.routines.save({ ...coachedRoutine('r3', 'Pull'), position: 2 })} />
    </>
  );
}

describe('área do aluno', () => {
  it('mostra rotinas, marca as do treinador e salva pela API', async () => {
    const online = withStudent();
    await renderWithData(
      <StudentDataProvider studentId="stu" name="@ana" coachId="me">
        <SaveProbe />
      </StudentDataProvider>,
      { online },
    );
    expect(await screen.findByText('@ana')).toBeTruthy();
    expect(screen.getByText('Criada por você')).toBeTruthy();
    expect(screen.getByText('Do aluno')).toBeTruthy();
    expect(screen.getByLabelText('Editar Push')).toBeTruthy();
    expect(screen.queryByLabelText('Editar Legs')).toBeNull();
    expect(screen.getByText('0 treinos finalizados')).toBeTruthy();

    await fireEvent.press(screen.getByText('Salvar teste'));
    await waitFor(() => expect(online.students.stu.routines.map((r) => r.id)).toContain('r3'));
    expect(await screen.findByLabelText('Editar Pull')).toBeTruthy();
  });

  it('erro ao carregar oferece tentar de novo', async () => {
    const online = withStudent();
    online.failWith = new Error('Failed to fetch');
    await renderWithData(
      <StudentDataProvider studentId="stu" name="@ana" coachId="me">
        <StudentView {...props} />
      </StudentDataProvider>,
      { online },
    );
    expect(await screen.findByText('Não foi possível carregar o aluno')).toBeTruthy();
    online.failWith = null;
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('@ana')).toBeTruthy();
  });
});
