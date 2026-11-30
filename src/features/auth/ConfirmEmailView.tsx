import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { AuthResult } from '@/services/auth';
import { validateOtp } from '@/services/auth-rules';
import { AppText, Button, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export interface ConfirmEmailViewProps {
  email: string;
  confirm: (email: string, code: string) => Promise<AuthResult>;
  resend: (email: string) => Promise<AuthResult>;
  onBack: () => void;
}

type Message = { text: string; tone: 'danger' | 'success' };

/** Spec §15: confirmar a conta nova com o código do email. Ao confirmar, a sessão entra no app. */
export function ConfirmEmailView({ email, confirm, resend, onBack }: ConfirmEmailViewProps) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<Message | null>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await fn());
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(async () => {
      const invalid = validateOtp(code);
      if (invalid) return { text: invalid, tone: 'danger' };
      const result = await confirm(email, code);
      return result.ok ? null : { text: result.message, tone: 'danger' };
    });

  const again = () =>
    run(async () => {
      const result = await resend(email);
      return result.ok ? { text: 'Código reenviado.', tone: 'success' } : { text: result.message, tone: 'danger' };
    });

  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      <AppText variant="title">Confirme seu email</AppText>
      <AppText tone="muted">{`Enviamos um código para ${email}.`}</AppText>
      <TextField
        label="Código"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        value={code}
        onChangeText={setCode}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Confirmar" onPress={() => void submit()} loading={busy} />
      <Button label="Reenviar código" variant="ghost" onPress={() => void again()} disabled={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      <Button label="Voltar" variant="ghost" onPress={onBack} disabled={busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
