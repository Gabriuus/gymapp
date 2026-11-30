import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, type TextInputInstance } from 'react-native';
import type { AuthResult } from '@/services/auth';
import { validateCredentials, validateNewPassword, validateOtp } from '@/services/auth-rules';
import { AppText, Button, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export interface ResetPasswordViewProps {
  initialEmail: string;
  requestCode: (email: string) => Promise<AuthResult>;
  reset: (email: string, code: string, password: string) => Promise<AuthResult>;
  onDone: () => void;
  onBack: () => void;
}

type Message = { text: string; tone: 'danger' | 'success' };

/** Spec §15: recuperar a senha com o código enviado por email. */
export function ResetPasswordView({ initialEmail, requestCode, reset, onDone, onBack }: ResetPasswordViewProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmationRef = useRef<TextInputInstance>(null);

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

  const send = (resend: boolean) =>
    run(async () => {
      const invalid = validateCredentials(email, '      ').email;
      if (invalid) return { text: invalid, tone: 'danger' };
      const result = await requestCode(email.trim());
      if (!result.ok) return { text: result.message, tone: 'danger' };
      setStep('code');
      return resend ? { text: 'Código reenviado.', tone: 'success' } : null;
    });

  const save = () =>
    run(async () => {
      const invalid = validateOtp(code) ?? validateNewPassword(password, confirmation);
      if (invalid) return { text: invalid, tone: 'danger' };
      const result = await reset(email.trim(), code, password);
      if (!result.ok) return { text: result.message, tone: 'danger' };
      onDone();
      return null;
    });

  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      <AppText variant="title">Recuperar senha</AppText>
      {step === 'email' ? (
        <>
          <AppText tone="muted">Informe o email da sua conta. Enviaremos um código para você criar uma senha nova.</AppText>
          <TextField
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            returnKeyType="send"
            onSubmitEditing={() => void send(false)}
          />
          <Button label="Enviar código" onPress={() => void send(false)} loading={busy} />
        </>
      ) : (
        <>
          <AppText tone="muted">{`Enviamos um código para ${email.trim()}.`}</AppText>
          <TextField
            label="Código"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            value={code}
            onChangeText={setCode}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Nova senha"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmationRef.current?.focus()}
          />
          <TextField
            ref={confirmationRef}
            label="Confirmar senha"
            secureTextEntry
            value={confirmation}
            onChangeText={setConfirmation}
            returnKeyType="go"
            onSubmitEditing={() => void save()}
          />
          <Button label="Salvar nova senha" onPress={() => void save()} loading={busy} />
          <Button label="Reenviar código" variant="ghost" onPress={() => void send(true)} disabled={busy} />
          <Button
            label="Usar outro email"
            variant="ghost"
            onPress={() => {
              setStep('email');
              setMessage(null);
            }}
            disabled={busy}
          />
        </>
      )}
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      <Button label="Voltar para o login" variant="ghost" onPress={onBack} disabled={busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
