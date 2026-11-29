import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { TrainerView } from '@/features/trainer/TrainerView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('TrainerView', () => {
  it('convida, aguarda e abre o aluno', async () => {
    const online = createFakeOnlineApi();
    online.knownUsers = { ana: { id: 'stu', displayName: 'Ana' } };
    const onOpenStudent = jest.fn();
    await renderWithData(<TrainerView onOpenStudent={onOpenStudent} />, { online });
    expect(await screen.findByText('Defina seu @usuário no Perfil para receber convites de treinadores.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), 'ninguem');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Usuário não encontrado.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), '@Ana');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Convite enviado para @ana.')).toBeTruthy();
    expect(screen.getByText('Aguardando resposta')).toBeTruthy();
    expect(screen.queryByLabelText('Abrir @ana')).toBeNull();

    online.links[0].status = 'active';
    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), 'ana');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Esse aluno já foi convidado.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Abrir @ana'));
    expect(onOpenStudent).toHaveBeenCalledWith('stu', '@ana');
  });

  it('aceita convite recebido e encerra o vínculo', async () => {
    const online = createFakeOnlineApi();
    online.links = [{ id: 'l1', coachId: 'c', studentId: 'me', status: 'pending', createdAt: '2026-11-29T10:00:00.000Z', otherUsername: 'treinador', otherDisplayName: 'Bruno', iAmCoach: false }];
    await renderWithData(<TrainerView onOpenStudent={jest.fn()} />, { online });
    expect(await screen.findByText('@treinador quer ser seu treinador')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Aceitar @treinador'));
    expect(await screen.findByText('Meus treinadores')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Encerrar @treinador'));
    await fireEvent.press(screen.getByText('Encerrar'));
    await waitFor(() => expect(online.links).toEqual([]));
    expect(await screen.findByText('Vínculo encerrado.')).toBeTruthy();
  });
});
