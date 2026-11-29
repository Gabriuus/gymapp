import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PreferencesCard } from '@/features/profile/PreferencesCard';
import { renderWithData, testRepos } from '@/testing/render';

describe('PreferencesCard', () => {
  it('altera unidade e descanso padrão', async () => {
    const repos = testRepos();
    await renderWithData(<PreferencesCard />, { repos });
    await fireEvent.press(await screen.findByLabelText('Unidade: Libras (lb)'));
    await fireEvent.press(screen.getByLabelText('Descanso padrão: 2:00'));
    await waitFor(async () => expect(await repos.profile.get()).toMatchObject({ unitSystem: 'imperial', defaultRestSeconds: 120 }));
    await waitFor(() => expect(screen.getByLabelText('Unidade: Libras (lb)').props.accessibilityState?.selected).toBe(true));
  });

  it('mostra erro se falhar', async () => {
    const repos = testRepos();
    jest.spyOn(repos.profile, 'update').mockRejectedValueOnce(new Error('x'));
    await renderWithData(<PreferencesCard />, { repos });
    await fireEvent.press(await screen.findByLabelText('Unidade: Libras (lb)'));
    expect(await screen.findByText('Não foi possível salvar a preferência.')).toBeTruthy();
  });
});
