import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseNoteCard } from '@/features/exercises/ExerciseNoteCard';
import { renderWithData, testRepos } from '@/testing/render';

describe('ExerciseNoteCard', () => {
  it('mostra, edita e salva a nota', async () => {
    const repos = testRepos();
    await repos.exerciseNotes.set(BENCH_ID, 'banco no furo 3');
    await renderWithData(<ExerciseNoteCard exerciseId={BENCH_ID} />, { repos });
    const field = await screen.findByDisplayValue('banco no furo 3');
    await fireEvent.changeText(field, 'pegada fechada');
    await fireEvent(field, 'blur');
    expect(await screen.findByText('Nota salva.')).toBeTruthy();
    await waitFor(async () => expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('pegada fechada'));
  });

  it('mostra erro se falhar', async () => {
    const repos = testRepos();
    jest.spyOn(repos.exerciseNotes, 'set').mockRejectedValueOnce(new Error('x'));
    await renderWithData(<ExerciseNoteCard exerciseId={BENCH_ID} />, { repos });
    const field = await screen.findByLabelText('Minha nota');
    await fireEvent.changeText(field, 'algo');
    await fireEvent(field, 'blur');
    expect(await screen.findByText('Não foi possível salvar a nota.')).toBeTruthy();
  });
});
