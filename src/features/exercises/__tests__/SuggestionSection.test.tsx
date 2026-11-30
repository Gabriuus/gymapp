import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SuggestionSection } from '@/features/exercises/SuggestionSection';
import type { Exercise } from '@/domain/types';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const own: Exercise = { id: 'e1', userId: 'u', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra', archivedAt: null , imageUrl: null};

describe('SuggestionSection', () => {
  it('envia sugestão com comentário e mostra pendente', async () => {
    const online = createFakeOnlineApi();
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    await fireEvent.press(await screen.findByText('Sugerir para o catálogo'));
    await fireEvent.changeText(screen.getByLabelText('Comentário da sugestão'), 'faço toda semana');
    await fireEvent.press(screen.getByText('Enviar sugestão'));
    expect(await screen.findByText('Sugestão pendente')).toBeTruthy();
    expect(online.suggestions[0]).toMatchObject({ exerciseId: 'e1', name: 'Remada', comment: 'faço toda semana', secondaryMuscles: ['biceps'] });
  });

  it('mostra recusada com motivo e permite sugerir de novo', async () => {
    const online = createFakeOnlineApi();
    await online.submitSuggestion({ exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: '' });
    await online.rejectSuggestion(online.suggestions[0].id, 'Já existe');
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    expect(await screen.findByText('Recusada: Já existe')).toBeTruthy();
    expect(screen.getByText('Sugerir para o catálogo')).toBeTruthy();
  });

  it('mostra erro sem conexão', async () => {
    const online = createFakeOnlineApi();
    online.failWith = new Error('Failed to fetch');
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    await waitFor(() => expect(screen.getByText('Não foi possível concluir. Verifique a conexão e tente de novo.')).toBeTruthy());
  });
});
