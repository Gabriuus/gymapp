import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { BENCH_ID, GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

const adminRepos = () => createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, role: 'admin' });

describe('catálogo do admin', () => {
  it('admin cria no catálogo', async () => {
    const repos = adminRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.press(await screen.findByLabelText('No catálogo (para todos)'));
    await fireEvent.changeText(screen.getByLabelText('Nome do exercício'), 'Agachamento hack');
    await fireEvent.press(screen.getByLabelText('Tipo: Peso e repetições'));
    await fireEvent.press(screen.getByLabelText('Músculo principal: Quadríceps'));
    await fireEvent.press(screen.getByLabelText('Equipamento: Máquina'));
    await fireEvent.press(screen.getByText('Criar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect((await repos.exercises.get(onCreated.mock.calls[0][0]))?.userId).toBeNull();
  });

  it('usuário comum não vê a opção de catálogo', async () => {
    await renderWithData(<NewExerciseView onCreated={jest.fn()} onCancel={jest.fn()} />);
    await screen.findByText('Novo exercício');
    expect(screen.queryByLabelText('No catálogo (para todos)')).toBeNull();
  });

  it('admin edita global', async () => {
    const onEdit = jest.fn();
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} onEdit={onEdit} />, { repos: adminRepos() });
    await fireEvent.press(await screen.findByText('Editar exercício'));
    expect(onEdit).toHaveBeenCalledWith(BENCH_ID);
    expect(screen.queryByText('Promover ao catálogo')).toBeNull();
    expect(screen.queryByText('Arquivar exercício')).toBeNull();
  });

  it('admin promove o próprio', async () => {
    const repos = adminRepos();
    const own = await repos.exercises.create({ name: 'Meu hack', trackingType: 'weight_reps', primaryMuscle: 'quadriceps', secondaryMuscles: [], equipment: 'maquina' });
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={jest.fn()} onEdit={jest.fn()} />, { repos });
    expect(await screen.findByText('Ainda sem recordes')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Promover ao catálogo'));
    await fireEvent.press(screen.getByText('Promover'));
    expect(await screen.findByText('Promovido ao catálogo.')).toBeTruthy();
    const globals = (await repos.exercises.list({ query: 'Meu hack' })).filter((e) => e.userId === null);
    expect(globals).toHaveLength(1);
  });

  it('usuário comum não edita global', async () => {
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} onEdit={jest.fn()} />, { repos: testRepos() });
    await screen.findByText('Supino reto (barra)');
    expect(screen.queryByText('Editar exercício')).toBeNull();
  });
});
