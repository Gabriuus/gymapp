import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SuggestionsView } from '@/features/admin/SuggestionsView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

async function withTwo() {
  const online = createFakeOnlineApi(() => new Date('2026-11-29T12:00:00.000Z'));
  await online.submitSuggestion({ exerciseId: 'e1', name: 'Remada pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: 'faço toda semana' });
  await online.submitSuggestion({ exerciseId: 'e2', name: 'Prancha 2', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum', comment: '' });
  return online;
}

describe('SuggestionsView', () => {
  it('aprova ajustando o nome', async () => {
    const online = await withTwo();
    await renderWithData(<SuggestionsView />, { online });
    expect(await screen.findByText('faço toda semana')).toBeTruthy();
    expect(screen.getByText('Costas · Barra · Peso e repetições')).toBeTruthy();
    const name = screen.getByLabelText('Nome no catálogo: Remada pendlay');
    await fireEvent.changeText(name, 'Remada Pendlay');
    await fireEvent.press(screen.getByLabelText('Aprovar Remada pendlay'));
    await waitFor(() => expect(online.suggestions[0].status).toBe('approved'));
    expect(online.suggestions[0].name).toBe('Remada Pendlay');
    await waitFor(() => expect(screen.queryByText('faço toda semana')).toBeNull());
  });

  it('recusa exige motivo', async () => {
    const online = await withTwo();
    await renderWithData(<SuggestionsView />, { online });
    await fireEvent.press(await screen.findByLabelText('Recusar Prancha 2'));
    expect(await screen.findByText('Informe o motivo da recusa.')).toBeTruthy();
    expect(online.suggestions[1].status).toBe('pending');
    await fireEvent.changeText(screen.getByLabelText('Motivo da recusa: Prancha 2'), 'Já existe Prancha');
    await fireEvent.press(screen.getByLabelText('Recusar Prancha 2'));
    await waitFor(() => expect(online.suggestions[1]).toMatchObject({ status: 'rejected', reviewNote: 'Já existe Prancha' }));
    await fireEvent.press(screen.getByText('Recusadas'));
    expect(await screen.findByText('Prancha 2')).toBeTruthy();
  });

  it('nome duplicado', async () => {
    const online = await withTwo();
    online.approveSuggestion = async () => {
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    };
    await renderWithData(<SuggestionsView />, { online });
    await fireEvent.press(await screen.findByLabelText('Aprovar Remada pendlay'));
    expect(await screen.findByText('Já existe um exercício com esse nome no catálogo.')).toBeTruthy();
  });
});
