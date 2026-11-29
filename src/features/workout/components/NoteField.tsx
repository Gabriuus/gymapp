import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { colors, radii, spacing, typography } from '@/ui/theme';

export interface NoteFieldProps {
  value: string;
  accessibilityLabel: string;
  placeholder: string;
  onCommit: (text: string) => void;
}

/** Texto livre que grava ao sair do campo e só se mudou (o rascunho não é sobrescrito pelo sync). */
export function NoteField({ value, accessibilityLabel, placeholder, onCommit }: NoteFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      value={draft ?? value}
      multiline
      onFocus={() => setDraft(value)}
      onChangeText={setDraft}
      onBlur={() => {
        const text = draft ?? value;
        setDraft(null);
        if (text !== value) onCommit(text);
      }}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  input: { ...typography.body, color: colors.text, backgroundColor: colors.surfaceAlt, borderRadius: radii.control, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 40 },
});
