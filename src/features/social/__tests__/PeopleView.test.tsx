import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PeopleView } from '@/features/social/PeopleView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('PeopleView', () => {
  it('segue perfis público e privado e deixa de seguir', async () => {
    const online = createFakeOnlineApi();
    online.knownUsers = { caio: { id: 'c', displayName: 'Caio' }, bia: { id: 'b', displayName: 'Bia', isPrivate: true } };
    const onOpenPerson = jest.fn();
    await renderWithData(<PeopleView onClose={jest.fn()} onOpenPerson={onOpenPerson} />, { online });

    await fireEvent.changeText(await screen.findByLabelText('@usuário para seguir'), 'caio');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Agora você segue @caio.')).toBeTruthy();
    await fireEvent.press(await screen.findByLabelText('Abrir perfil de @caio'));
    expect(onOpenPerson).toHaveBeenCalledWith('c');

    await fireEvent.changeText(screen.getByLabelText('@usuário para seguir'), '@bia');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Pedido enviado para @bia.')).toBeTruthy();
    expect(screen.getByText('Pedido pendente')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário para seguir'), 'ninguem');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Usuário não encontrado.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Deixar de seguir @caio'));
    await waitFor(() => expect(online.follows.map((f) => f.name)).toEqual(['@bia']));
  });

  it('pedidos recebidos, seguidores e perfil privado', async () => {
    const online = createFakeOnlineApi();
    online.follows = [
      { id: 'f1', followerId: 'x', followeeId: 'me', status: 'pending', createdAt: '2026-12-01T10:00:00.000Z', name: '@xico', iFollow: false },
      { id: 'f2', followerId: 'y', followeeId: 'me', status: 'active', createdAt: '2026-12-01T10:00:00.000Z', name: '@yara', iFollow: false },
    ];
    await renderWithData(<PeopleView onClose={jest.fn()} />, { online });
    await fireEvent.press(await screen.findByLabelText('Aceitar @xico'));
    await waitFor(() => expect(online.follows[0].status).toBe('active'));
    await fireEvent.press(await screen.findByLabelText('Remover @yara'));
    await waitFor(() => expect(online.follows.map((f) => f.name)).toEqual(['@xico']));
    await fireEvent.press(screen.getByLabelText('Perfil privado'));
    await waitFor(() => expect(online.isPrivate).toBe(true));
  });
});
