import { fireEvent, screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { AdminCard } from '@/features/admin/AdminCard';
import { renderWithData } from '@/testing/render';

describe('AdminCard', () => {
  it('só aparece para admin', async () => {
    const cb = { onInvites: jest.fn(), onSuggestions: jest.fn() };
    const view = await renderWithData(<AdminCard {...cb} />);
    expect(screen.queryByText('Convites')).toBeNull();
    view.unmount();
    await renderWithData(<AdminCard {...cb} />, { repos: createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, role: 'admin' }) });
    await fireEvent.press(await screen.findByText('Convites'));
    await fireEvent.press(screen.getByText('Sugestões'));
    expect(cb.onInvites).toHaveBeenCalled();
    expect(cb.onSuggestions).toHaveBeenCalled();
  });
});
