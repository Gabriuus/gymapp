import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { normalizeUsername, validateUsername } from '@/features/trainer/username';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { Follow } from '@/services/social';
import { AppText, Button, Card, Chip, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { followErrorMessage } from './social-errors';

export function PeopleView({ onClose, onOpenPerson }: { onClose?: () => void; onOpenPerson?: (userId: string) => void }) {
  const api = useOnlineApi();
  const syncedPrivate = useLiveQuery((r) => r.profile.isPrivate(), []).data;
  const [privateOverride, setPrivateOverride] = useState<boolean | null>(null);
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const load = useCallback(async () => {
    try {
      setFollows(await api.listFollows());
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
      setFollows([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: () => Promise<string | null>, errorText: (e: unknown) => string = onlineErrorMessage) => {
    setBusy(true);
    setMessage(null);
    try {
      const success = await action();
      if (success) setMessage({ text: success, tone: 'success' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'danger' });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const follow = () => {
    const name = normalizeUsername(username);
    if (validateUsername(name)) {
      setMessage({ text: 'Digite o @usuário da pessoa (3 a 20 letras minúsculas, números ou _).', tone: 'danger' });
      return;
    }
    void act(async () => {
      const status = await api.followUser(name);
      setUsername('');
      return status === 'active' ? `Agora você segue @${name}.` : `Pedido enviado para @${name}.`;
    }, followErrorMessage);
  };

  const isPrivate = privateOverride ?? syncedPrivate ?? false;
  const togglePrivate = () =>
    void act(async () => {
      await api.setPrivate(!isPrivate);
      setPrivateOverride(!isPrivate);
      return !isPrivate ? 'Perfil privado: novos seguidores precisam da sua aprovação.' : 'Perfil público: os pedidos pendentes foram aceitos.';
    });

  const all = follows ?? [];
  const requests = all.filter((f) => !f.iFollow && f.status === 'pending');
  const following = all.filter((f) => f.iFollow);
  const followers = all.filter((f) => !f.iFollow && f.status === 'active');

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Pessoas</AppText>
    </View>
  ) : undefined;

  return (
    <ScreenContainer header={header}>
      <Card>
        <Chip label="Perfil privado" accessibilityLabel="Perfil privado" selected={isPrivate} onPress={togglePrivate} />
        <AppText tone="faint">
          {isPrivate ? 'Quem quiser seguir você precisa da sua aprovação.' : 'Qualquer pessoa pode seguir você e ver seus treinos.'}
        </AppText>
      </Card>

      <Card>
        <TextField label="Seguir alguém" accessibilityLabel="@usuário para seguir" placeholder="@usuario" autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} />
        <Button label="Seguir" icon="person-add-outline" onPress={follow} loading={busy} />
      </Card>
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}

      {requests.length > 0 ? <AppText variant="caption" tone="muted">Pedidos para seguir você</AppText> : null}
      {requests.map((f) => (
        <Card key={f.id}>
          <AppText variant="heading">{f.name}</AppText>
          <View style={styles.row}>
            <Button label="Aceitar" size="sm" accessibilityLabel={`Aceitar ${f.name}`} disabled={busy} onPress={() => void act(async () => { await api.respondFollow(f.id, true); return null; })} />
            <Button label="Recusar" size="sm" variant="secondary" accessibilityLabel={`Recusar ${f.name}`} disabled={busy} onPress={() => void act(async () => { await api.respondFollow(f.id, false); return null; })} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Seguindo</AppText>
      {follows !== null && following.length === 0 ? <AppText tone="muted">Você ainda não segue ninguém.</AppText> : null}
      {following.map((f) => (
        <Card key={f.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <PersonName follow={f} onOpenPerson={onOpenPerson} />
              {f.status === 'pending' ? <AppText tone="muted">Pedido pendente</AppText> : null}
            </View>
            <IconButton icon="person-remove-outline" color={colors.danger} accessibilityLabel={`Deixar de seguir ${f.name}`} onPress={() => void act(async () => { await api.removeFollow(f.id); return null; })} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Seguidores</AppText>
      {follows !== null && followers.length === 0 ? <AppText tone="muted">Ninguém segue você ainda.</AppText> : null}
      {followers.map((f) => (
        <Card key={f.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <PersonName follow={f} onOpenPerson={onOpenPerson} />
            </View>
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Remover ${f.name}`} onPress={() => void act(async () => { await api.removeFollow(f.id); return null; })} />
          </View>
        </Card>
      ))}
    </ScreenContainer>
  );
}

/** Nome que abre o perfil da outra pessoa do vínculo (spec §16.2). */
function PersonName({ follow, onOpenPerson }: { follow: Follow; onOpenPerson?: (userId: string) => void }) {
  if (!onOpenPerson) return <AppText variant="heading">{follow.name}</AppText>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Abrir perfil de ${follow.name}`} onPress={() => onOpenPerson(follow.iFollow ? follow.followeeId : follow.followerId)}>
      <AppText variant="heading" tone="primary">{follow.name}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
