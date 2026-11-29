import { useState } from 'react';
import { useLiveQuery } from '@/data/useLiveQuery';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, TextField } from '@/ui/components';
import { normalizeUsername, validateUsername } from './username';

export function UsernameCard() {
  const api = useOnlineApi();
  const current = useLiveQuery((r) => r.profile.username(), []).data;
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const save = async () => {
    const value = normalizeUsername(draft ?? saved ?? current ?? '');
    const invalid = validateUsername(value);
    if (invalid) {
      setMessage({ text: invalid, tone: 'danger' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await api.setUsername(value);
      // O perfil local só recebe o valor no próximo sync; até lá, mostra o que acabou de ser salvo.
      setSaved(value);
      setDraft(null);
      setMessage({ text: 'Nome de usuário salvo.', tone: 'success' });
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      setMessage({
        text: code === '23505' ? 'Esse nome de usuário já está em uso.' : code === '23514' ? 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.' : onlineErrorMessage(e),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="caption" tone="muted">@usuário</AppText>
      <AppText tone="faint">É por ele que um treinador convida você.</AppText>
      <TextField
        label="@usuário"
        accessibilityLabel="@usuário"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="seu_usuario"
        value={draft ?? saved ?? current ?? ''}
        onChangeText={setDraft}
      />
      <Button label="Salvar @usuário" variant="secondary" onPress={() => void save()} loading={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </Card>
  );
}
