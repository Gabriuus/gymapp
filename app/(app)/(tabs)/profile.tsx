import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useData } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { Button, ScreenContainer } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { diagnoseSync } from '@/data/powersync/diagnose';
import { AdminCard } from '@/features/admin/AdminCard';
import { UsernameCard } from '@/features/trainer/UsernameCard';
import { PreferencesCard } from '@/features/profile/PreferencesCard';
import { ChangePasswordCard } from '@/features/profile/ChangePasswordCard';
import { changePassword } from '@/services/auth';

const LABELS = { sincronizado: 'Sincronizado', pendente: 'Pendente', offline: 'Offline' } as const;

export default function ProfileTab() {
  const { repos, syncLabel, syncError, signOutAndClear } = useData();
  const { user, offline } = useSession();
  const router = useRouter();
  const [catalogCount, setCatalogCount] = useState(0);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [focused, setFocused] = useState(false);
  /** Último valor de `saved` copiado para o campo: `name` diferente dele é edição não salva. */
  const baseline = useRef('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [diagnosis, setDiagnosis] = useState<string | null>(null);

  useEffect(() => {
    if (!syncError || diagnosis) return;
    void diagnoseSync().then(setDiagnosis);
  }, [syncError, diagnosis]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const exercises = await repos.exercises.list();
        const profile = await repos.profile.get();
        if (!active) return;
        setCatalogCount(exercises.filter((e) => e.userId === null).length);
        setSaved(profile.displayName);
      } catch {
        // Banco fechando no logout: ignora.
      }
    };
    void load();
    const off = repos.subscribe(() => void load());
    return () => {
      active = false;
      off();
    };
  }, [repos]);

  // Só copia `saved` para o campo fora de edição: sem foco e sem alteração pendente (ou quando
  // `saved` já alcançou o que foi digitado).
  useEffect(() => {
    if (focused) return;
    if (name !== baseline.current && name !== saved) return;
    baseline.current = saved;
    setName(saved);
  }, [saved, focused, name]);

  const saveName = () => {
    setFocused(false);
    if (name === saved) return;
    repos.profile.update({ displayName: name }).catch(() => setMessage('Não foi possível salvar o nome.'));
  };

  const leave = async (force: boolean) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await signOutAndClear({ force });
      // 'done': a sessão acabou e esta tela vai desmontar.
      if (result.status === 'pending') {
        setPendingCount(result.count);
        setBusy(false);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Não foi possível sair. Tente novamente.');
      setBusy(false);
    }
  };

  return (
    <ScreenContainer contentStyle={styles.content}>
      <Text style={styles.label}>Conta</Text>
      <Text style={styles.value}>{user?.email}</Text>
      {offline && <Text style={styles.muted}>Sem conexão: a sessão será renovada quando a rede voltar.</Text>}
      <Text style={styles.label}>Sincronização</Text>
      <Text style={[styles.value, syncLabel === 'sincronizado' ? styles.ok : styles.muted]}>{LABELS[syncLabel]}</Text>
      {syncError && <Text selectable style={[styles.muted, { color: colors.danger }]}>Erro do sync: {syncError}</Text>}
      {syncError && diagnosis && <Text selectable style={styles.muted}>Diagnóstico: {diagnosis}</Text>}
      <Text style={[styles.value, styles.spaced]}>Catálogo: {catalogCount} exercícios</Text>
      <Text style={styles.label}>Nome</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        onFocus={() => setFocused(true)}
        onBlur={saveName}
        placeholder="Seu nome"
        placeholderTextColor={colors.textFaint}
      />
      <View style={styles.spaced}>
        <PreferencesCard />
      </View>
      <View style={styles.spaced}>
        <UsernameCard />
      </View>
      <View style={styles.spaced}>
        <ChangePasswordCard onChange={changePassword} />
      </View>
      <View style={styles.spaced}>
        <AdminCard onInvites={() => router.push('/admin/invites')} onSuggestions={() => router.push('/admin/suggestions')} />
      </View>
      <View style={styles.spaced}>
        <Button label="Ajuda" icon="help-circle-outline" variant="secondary" onPress={() => router.push('/help')} fullWidth />
      </View>
      {message &&<Text style={styles.muted}>{message}</Text>}
      {pendingCount === null ? (
        <Pressable style={[styles.signOut, busy && styles.disabled]} disabled={busy} onPress={() => void leave(false)}>
          <Text style={styles.signOutText}>Sair</Text>
        </Pressable>
      ) : (
        <View style={styles.confirm}>
          <Text style={styles.value}>
            Você tem {pendingCount} {pendingCount === 1 ? 'alteração não sincronizada' : 'alterações não sincronizadas'}. Sair agora apaga essas alterações deste aparelho.
          </Text>
          <View style={styles.confirmRow}>
            <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={() => setPendingCount(null)}>
              <Text style={styles.buttonText}>Cancelar</Text>
            </Pressable>
            <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={() => void leave(true)}>
              <Text style={styles.signOutText}>Sair e apagar</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xs },
  label: { color: colors.textMuted, fontSize: 12, textTransform: 'uppercase', marginTop: spacing.md },
  value: { color: colors.text, fontSize: 16 },
  ok: { color: colors.success },
  muted: { color: colors.textMuted },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, padding: spacing.md, fontSize: 16 },
  signOut: { marginTop: spacing.xl, padding: spacing.md, alignItems: 'center', borderRadius: radii.control, backgroundColor: colors.surface },
  signOutText: { color: colors.danger, fontWeight: '700' },
  confirm: { marginTop: spacing.xl, gap: spacing.md, padding: spacing.md, borderRadius: radii.control, backgroundColor: colors.surface },
  confirmRow: { flexDirection: 'row', gap: spacing.md },
  button: { flex: 1, padding: spacing.md, alignItems: 'center', borderRadius: radii.control, backgroundColor: colors.surfaceAlt },
  buttonText: { color: colors.text, fontWeight: '700' },
  spaced: { marginTop: spacing.md },
  disabled: { opacity: 0.5 },
});
