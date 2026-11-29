import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { linkName, onlineErrorMessage, type CoachLink } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, ConfirmDialog, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { normalizeUsername, validateUsername } from './username';

export interface TrainerViewProps {
  onOpenStudent: (studentId: string, name: string) => void;
  /** Muda quando a aba ganha foco: recarrega os vínculos. */
  refreshToken?: number;
}

function inviteErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P0002') return 'Usuário não encontrado.';
  if (code === '23505') return 'Esse aluno já foi convidado.';
  if (code === '22023') return 'Você não pode ser seu próprio aluno.';
  return onlineErrorMessage(e);
}

export function TrainerView({ onOpenStudent, refreshToken = 0 }: TrainerViewProps) {
  const api = useOnlineApi();
  const username = useLiveQuery((r) => r.profile.username(), []).data;
  const [links, setLinks] = useState<CoachLink[] | null>(null);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
  const [ending, setEnding] = useState<CoachLink | null>(null);

  const load = useCallback(async () => {
    try {
      setLinks(await api.listCoachLinks());
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
      setLinks([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const act = async (action: () => Promise<void>, success: string | null, errorText: (e: unknown) => string = onlineErrorMessage) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ text: success, tone: 'success' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'danger' });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const sendInvite = () => {
    const name = normalizeUsername(invite);
    if (validateUsername(name)) {
      setMessage({ text: 'Digite o @usuário que o aluno salvou no Perfil (3 a 20 letras minúsculas, números ou _).', tone: 'danger' });
      return;
    }
    void act(async () => {
      await api.inviteStudent(name);
      setInvite('');
    }, `Convite enviado para @${name}.`, inviteErrorMessage);
  };

  const all = links ?? [];
  const received = all.filter((l) => !l.iAmCoach && l.status === 'pending');
  const coaches = all.filter((l) => !l.iAmCoach && l.status === 'active');
  const students = all.filter((l) => l.iAmCoach);

  return (
    <ScreenContainer>
      {username === null ? (
        <Card>
          <AppText tone="muted">Defina seu @usuário no Perfil para receber convites de treinadores.</AppText>
        </Card>
      ) : null}
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}

      {received.length > 0 ? <AppText variant="caption" tone="muted">Convites recebidos</AppText> : null}
      {received.map((l) => (
        <Card key={l.id}>
          <AppText>{`${linkName(l)} quer ser seu treinador`}</AppText>
          <View style={styles.row}>
            <Button label="Aceitar" size="sm" accessibilityLabel={`Aceitar ${linkName(l)}`} disabled={busy} onPress={() => void act(() => api.respondCoachInvite(l.id, true), 'Convite aceito.')} />
            <Button label="Recusar" size="sm" variant="secondary" accessibilityLabel={`Recusar ${linkName(l)}`} disabled={busy} onPress={() => void act(() => api.respondCoachInvite(l.id, false), null)} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Meus alunos</AppText>
      <Card>
        <TextField label="Convidar aluno" accessibilityLabel="@usuário do aluno" placeholder="@usuario" autoCapitalize="none" autoCorrect={false} value={invite} onChangeText={setInvite} />
        <Button label="Convidar" icon="person-add-outline" onPress={sendInvite} loading={busy} />
      </Card>
      {links !== null && students.length === 0 ? <AppText tone="muted">Nenhum aluno ainda.</AppText> : null}
      {students.map((l) => (
        <Card key={l.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading">{linkName(l)}</AppText>
              <AppText tone="muted">{l.status === 'active' ? 'Aluno' : 'Aguardando resposta'}</AppText>
            </View>
            {l.status === 'active' ? (
              <Button label="Abrir" size="sm" accessibilityLabel={`Abrir ${linkName(l)}`} onPress={() => onOpenStudent(l.studentId, linkName(l))} />
            ) : null}
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Encerrar ${linkName(l)}`} onPress={() => setEnding(l)} />
          </View>
        </Card>
      ))}

      {coaches.length > 0 ? <AppText variant="caption" tone="muted">Meus treinadores</AppText> : null}
      {coaches.map((l) => (
        <Card key={l.id}>
          <View style={styles.row}>
            <AppText variant="heading" style={styles.flex}>{linkName(l)}</AppText>
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Encerrar ${linkName(l)}`} onPress={() => setEnding(l)} />
          </View>
        </Card>
      ))}

      <ConfirmDialog
        visible={ending !== null}
        title="Encerrar vínculo?"
        message={
          ending?.iAmCoach
            ? 'O aluno fica com as rotinas que você criou e passa a poder editá-las.'
            : 'As rotinas desse treinador ficam com você e passam a ser editáveis.'
        }
        confirmLabel="Encerrar"
        destructive
        onConfirm={() => {
          const link = ending;
          setEnding(null);
          if (link) void act(() => api.endCoachLink(link.id), 'Vínculo encerrado.');
        }}
        onCancel={() => setEnding(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
