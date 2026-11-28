import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useData } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors, radii, spacing } from '@/ui/theme';

const LABELS = { sincronizado: 'Sincronizado', pendente: 'Pendente', offline: 'Offline' } as const;

export default function ProfileTab() {
  const { repos, syncLabel, signOutAndClear } = useData();
  const { session } = useSession();
  const [catalogCount, setCatalogCount] = useState(0);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  useEffect(() => setName(saved), [saved]);

  const saveName = () => {
    if (name === saved) return;
    repos.profile.update({ displayName: name }).catch(() => setMessage('Não foi possível salvar o nome.'));
  };

  const leave = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await signOutAndClear();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Não foi possível sair. Tente novamente.');
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Text style={styles.label}>Conta</Text>
      <Text style={styles.value}>{session?.user.email}</Text>
      <Text style={styles.label}>Sincronização</Text>
      <Text style={[styles.value, syncLabel === 'sincronizado' ? styles.ok : styles.muted]}>{LABELS[syncLabel]}</Text>
      <Text style={[styles.value, styles.spaced]}>Catálogo: {catalogCount} exercícios</Text>
      <Text style={styles.label}>Nome</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} onBlur={saveName} placeholder="Seu nome" placeholderTextColor={colors.textFaint} />
      {message && <Text style={styles.muted}>{message}</Text>}
      <Pressable style={[styles.signOut, busy && styles.disabled]} disabled={busy} onPress={() => void leave()}>
        <Text style={styles.signOutText}>Sair</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.xs, width: '100%', maxWidth: 720, alignSelf: 'center' },
  label: { color: colors.textMuted, fontSize: 12, textTransform: 'uppercase', marginTop: spacing.md },
  value: { color: colors.text, fontSize: 16 },
  ok: { color: colors.success },
  muted: { color: colors.textMuted },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, padding: spacing.md, fontSize: 16 },
  signOut: { marginTop: spacing.xl, padding: spacing.md, alignItems: 'center', borderRadius: radii.control, backgroundColor: colors.surface },
  signOutText: { color: colors.danger, fontWeight: '700' },
  spaced: { marginTop: spacing.md },
  disabled: { opacity: 0.5 },
});
