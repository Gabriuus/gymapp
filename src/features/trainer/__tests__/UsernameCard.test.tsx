import { fireEvent, screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { UsernameCard } from '@/features/trainer/UsernameCard';
import { normalizeUsername, validateUsername } from '@/features/trainer/username';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('@usuário', () => {
  it('normaliza e valida', () => {
    expect(normalizeUsername('  @Ana_1 ')).toBe('ana_1');
    expect(validateUsername('ana_1')).toBeNull();
    expect(validateUsername('an')).toBe('Use de 3 a 20 caracteres: letras minúsculas, números ou _.');
  });

  it('mostra o atual e salva um novo', async () => {
    const online = createFakeOnlineApi();
    await renderWithData(<UsernameCard />, { online, repos: createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, username: 'ana' }) });
    const field = await screen.findByDisplayValue('ana');
    await fireEvent.changeText(field, '@Ana_Silva');
    await fireEvent.press(screen.getByText('Salvar @usuário'));
    expect(await screen.findByText('Nome de usuário salvo.')).toBeTruthy();
    expect(online.username).toBe('ana_silva');
  });

  it('avisa quando já existe', async () => {
    const online = createFakeOnlineApi();
    online.takenUsernames = ['ana'];
    await renderWithData(<UsernameCard />, { online });
    await fireEvent.changeText(await screen.findByLabelText('@usuário'), 'ana');
    await fireEvent.press(screen.getByText('Salvar @usuário'));
    expect(await screen.findByText('Esse nome de usuário já está em uso.')).toBeTruthy();
  });
});
