import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { InvitesView } from '@/features/admin/InvitesView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const NOW = new Date('2026-11-29T12:00:00.000Z');

describe('InvitesView', () => {
  it('gera, lista e revoga', async () => {
    const online = createFakeOnlineApi(() => NOW);
    await renderWithData(<InvitesView now={() => NOW} origin="https://app.exemplo" newCode={() => 'AB12-CD34'} />, { online });
    expect(await screen.findByText('Nenhum convite ainda')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Validade: 30 dias'));
    await fireEvent.changeText(screen.getByLabelText('Observação do convite'), 'João');
    await fireEvent.press(screen.getByText('Gerar convite'));
    expect(await screen.findByText('https://app.exemplo/sign-in?invite=AB12-CD34')).toBeTruthy();
    expect(online.invites[0]).toMatchObject({ code: 'AB12-CD34', note: 'João', expiresAt: '2026-12-29T12:00:00.000Z' });
    expect(screen.getByText(/Ativo até 29\/12/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Revogar AB12-CD34'));
    await fireEvent.press(screen.getByText('Revogar'));
    await waitFor(() => expect(screen.getByText('Revogado')).toBeTruthy());
  });

  it('erro sem conexão', async () => {
    const online = createFakeOnlineApi(() => NOW);
    online.failWith = new Error('Failed to fetch');
    await renderWithData(<InvitesView now={() => NOW} origin={null} newCode={() => 'AB12-CD34'} />, { online });
    expect(await screen.findByText('Não foi possível concluir. Verifique a conexão e tente de novo.')).toBeTruthy();
  });
});
