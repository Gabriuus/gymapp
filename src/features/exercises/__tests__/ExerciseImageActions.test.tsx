import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, USER_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseImageActions } from '@/features/exercises/ExerciseImageActions';
import { pickExerciseImage } from '@/features/exercises/pick-image';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData, testRepos } from '@/testing/render';

jest.mock('@/features/exercises/pick-image', () => ({ canPickImage: true, pickExerciseImage: jest.fn() }));

describe('ExerciseImageActions', () => {
  it('envia, grava a URL e remove a imagem do próprio exercício', async () => {
    (pickExerciseImage as jest.Mock).mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
    const repos = testRepos();
    const online = createFakeOnlineApi();
    const own = await repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    const view = await renderWithData(<ExerciseImageActions exercise={own} isAdmin={false} />, { repos, online });

    await fireEvent.press(screen.getByText('Adicionar imagem'));
    expect(await screen.findByText('Imagem atualizada.')).toBeTruthy();
    expect(Object.keys(online.uploads)).toEqual([`${USER_ID}/${own.id}.jpg`]);
    const updated = (await repos.exercises.get(own.id))!;
    expect(updated.imageUrl).toMatch(/^https:\/\/fake\.storage\//);

    await view.unmount();
    await renderWithData(<ExerciseImageActions exercise={updated} isAdmin={false} />, { repos, online });
    await fireEvent.press(screen.getByText('Remover imagem'));
    await waitFor(async () => expect((await repos.exercises.get(own.id))?.imageUrl).toBeNull());
  });

  it('no catálogo, só o admin vê; admin envia para catalog/', async () => {
    (pickExerciseImage as jest.Mock).mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
    const repos = testRepos();
    const online = createFakeOnlineApi();
    const bench = (await repos.exercises.get(BENCH_ID))!;
    const view = await renderWithData(<ExerciseImageActions exercise={bench} isAdmin={false} />, { repos, online });
    expect(screen.queryByText('Adicionar imagem')).toBeNull();
    await view.unmount();

    await renderWithData(<ExerciseImageActions exercise={bench} isAdmin />, { repos, online });
    jest.spyOn(repos.exercises, 'update').mockResolvedValue();
    await fireEvent.press(screen.getByText('Adicionar imagem'));
    expect(await screen.findByText('Imagem atualizada.')).toBeTruthy();
    expect(Object.keys(online.uploads)).toEqual([`catalog/${BENCH_ID}.jpg`]);
  });

  it('cancelar não faz nada; falha mostra a mensagem', async () => {
    const repos = testRepos();
    const online = createFakeOnlineApi();
    const own = await repos.exercises.create({ name: 'X', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    (pickExerciseImage as jest.Mock).mockResolvedValueOnce(null);
    await renderWithData(<ExerciseImageActions exercise={own} isAdmin={false} />, { repos, online });
    await fireEvent.press(screen.getByText('Adicionar imagem'));
    expect(Object.keys(online.uploads)).toEqual([]);

    (pickExerciseImage as jest.Mock).mockResolvedValueOnce(new Blob(['x']));
    online.failWith = new Error('offline');
    await fireEvent.press(screen.getByText('Adicionar imagem'));
    expect(await screen.findByText('Não foi possível concluir. Verifique a conexão e tente de novo.')).toBeTruthy();
  });
});
