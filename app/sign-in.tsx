import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputInstance, View } from 'react-native';
import { ConfirmEmailView } from '@/features/auth/ConfirmEmailView';
import { confirmSignUp, resendSignUpCode, signIn, signUp } from '@/services/auth';
import { authErrorMessage, validateCredentials, validateInviteCode } from '@/services/auth-rules';
import { colors, radii, spacing } from '@/ui/theme';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const params = useLocalSearchParams<{ invite?: string }>();
  const [invite, setInvite] = useState(typeof params.invite === 'string' ? params.invite : '');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const router = useRouter();
  /** Email da conta aguardando o código de confirmação (spec §15). */
  const [confirming, setConfirming] = useState<string | null>(null);

  async function submit(mode: 'signIn' | 'signUp') {
    const errors = validateCredentials(email, password);
    if (errors.email || errors.password) {
      setMessage(errors.email ?? errors.password ?? null);
      return;
    }
    if (mode === 'signUp') {
      const inviteError = validateInviteCode(invite);
      if (inviteError) {
        setMessage(inviteError);
        return;
      }
    }
    setBusy(true);
    setMessage(null);
    try {
      if (mode === 'signIn') {
        const result = await signIn(email, password);
        if (result.ok) return;
        if (result.unconfirmed) {
          // Conta sem confirmação: manda um código novo e abre o passo do código.
          await resendSignUpCode(email);
          setConfirming(email.trim());
        } else setMessage(result.message);
      } else {
        const result = await signUp(email, password, invite);
        if (!result.ok) setMessage(result.message);
        else if (result.needsConfirmation) setConfirming(email.trim());
      }
    } catch (e) {
      setMessage(authErrorMessage(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  if (confirming) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ConfirmEmailView email={confirming} confirm={confirmSignUp} resend={resendSignUpCode} onBack={() => setConfirming(null)} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Treinos</Text>
      <TextInput style={styles.input} placeholder="Email" placeholderTextColor={colors.textFaint} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
      <TextInput
        ref={passwordRef}
        style={styles.input}
        placeholder="Senha"
        placeholderTextColor={colors.textFaint}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        returnKeyType="go"
        onSubmitEditing={() => {
          if (!busy) submit('signIn');
        }}
      />
      <TextInput
        style={styles.input}
        placeholder="Código de convite (para criar conta)"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="characters"
        value={invite}
        onChangeText={setInvite}
        accessibilityLabel="Código de convite"
      />
      {message && <Text style={styles.message}>{message}</Text>}
      <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={() => submit('signIn')}>
        <Text style={styles.buttonText}>Entrar</Text>
      </Pressable>
      <Pressable style={[styles.secondary, busy && styles.disabled]} disabled={busy} onPress={() => submit('signUp')}>
        <Text style={styles.secondaryText}>Criar conta</Text>
      </Pressable>
      <Pressable
        style={styles.secondary}
        disabled={busy}
        // Sem o email na URL: ele ficaria no histórico do navegador.
        onPress={() => router.push('/reset-password')}
      >
        <Text style={styles.secondaryText}>Esqueci minha senha</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', marginBottom: spacing.lg },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, padding: spacing.md, fontSize: 16 },
  message: { color: colors.textMuted },
  button: { backgroundColor: colors.primary, borderRadius: radii.control, padding: spacing.md, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondary: { padding: spacing.md, alignItems: 'center' },
  secondaryText: { color: colors.primary, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
