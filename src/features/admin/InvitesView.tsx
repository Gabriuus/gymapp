import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { inviteLink, inviteStatus, newInviteCode, onlineErrorMessage, type Invite } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, Chip, ConfirmDialog, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

const DAYS = [7, 30, 90];

export interface InvitesViewProps {
  onClose?: () => void;
  now?: () => Date;
  /** Origem para montar o link (web); `null` mostra só o código. */
  origin: string | null;
  newCode?: () => string;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function InvitesView({ onClose, now = () => new Date(), origin, newCode = () => newInviteCode() }: InvitesViewProps) {
  const api = useOnlineApi();
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setInvites(await api.listInvites());
    } catch (e) {
      setError(onlineErrorMessage(e));
      setInvites([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const code = newCode();
      const expiresAt = new Date(now().getTime() + days * 86_400_000).toISOString();
      await api.createInvite({ code, expiresAt, note: note.trim() });
      setCreated(code);
      setNote('');
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (code: string) => {
    try {
      await api.revokeInvite(code);
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    }
  };

  const label = (i: Invite) => {
    const s = inviteStatus(i, now());
    if (s === 'ativo') return `Ativo até ${shortDate(i.expiresAt)}`;
    return { usado: 'Usado', expirado: 'Expirado', revogado: 'Revogado' }[s];
  };

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Convites</AppText>
    </View>
  ) : undefined;

  return (
    <ScreenContainer header={header}>
      <Card>
        <AppText variant="heading">Novo convite</AppText>
        <View style={styles.chips}>
          {DAYS.map((d) => (
            <Chip key={d} label={`${d} dias`} accessibilityLabel={`Validade: ${d} dias`} selected={days === d} onPress={() => setDays(d)} />
          ))}
        </View>
        <TextField label="Observação" accessibilityLabel="Observação do convite" placeholder="Para quem é?" value={note} onChangeText={setNote} />
        <Button label="Gerar convite" icon="add" onPress={() => void generate()} loading={busy} />
        {created ? (
          <View style={styles.created}>
            <AppText variant="title" tabular selectable>{created}</AppText>
            {origin ? <AppText tone="primary" selectable>{inviteLink(created, origin)}</AppText> : null}
          </View>
        ) : null}
      </Card>

      {error ? <AppText tone="danger">{error}</AppText> : null}
      {invites !== null && invites.length === 0 && !error ? <EmptyState icon="mail-outline" title="Nenhum convite ainda" /> : null}
      {(invites ?? []).map((i) => (
        <Card key={i.code}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading" tabular selectable>{i.code}</AppText>
              <AppText tone="muted">{label(i)}</AppText>
              {i.note ? <AppText tone="faint">{i.note}</AppText> : null}
            </View>
            {inviteStatus(i, now()) === 'ativo' ? (
              <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Revogar ${i.code}`} onPress={() => setRevoking(i.code)} />
            ) : null}
          </View>
        </Card>
      ))}

      <ConfirmDialog
        visible={revoking !== null}
        title="Revogar convite?"
        message="Ele deixa de funcionar para novos cadastros."
        confirmLabel="Revogar"
        destructive
        onConfirm={() => {
          const code = revoking;
          setRevoking(null);
          if (code) void revoke(code);
        }}
        onCancel={() => setRevoking(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  created: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
