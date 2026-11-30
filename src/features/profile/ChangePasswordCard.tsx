import { useState } from 'react';
import type { AuthResult } from '@/services/auth';
import { validateNewPassword } from '@/services/auth-rules';
import { AppText, Button, Card, TextField } from '@/ui/components';

/** Spec §15: trocar a senha já logado. Exige internet. */
export function ChangePasswordCard({ onChange }: { onChange: (password: string) => Promise<AuthResult> }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const save = async () => {
    const invalid = validateNewPassword(password, confirmation);
    if (invalid) return setMessage({ text: invalid, tone: 'danger' });
    setBusy(true);
    setMessage(null);
    try {
      const result = await onChange(password);
      if (!result.ok) return setMessage({ text: result.message, tone: 'danger' });
      setPassword('');
      setConfirmation('');
      setMessage({ text: 'Senha alterada.', tone: 'success' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="caption" tone="muted">Senha</AppText>
      <TextField label="Nova senha" secureTextEntry value={password} onChangeText={setPassword} />
      <TextField
        label="Confirmar senha"
        secureTextEntry
        value={confirmation}
        onChangeText={setConfirmation}
        returnKeyType="go"
        onSubmitEditing={() => void save()}
      />
      <Button label="Alterar senha" variant="secondary" onPress={() => void save()} loading={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </Card>
  );
}
