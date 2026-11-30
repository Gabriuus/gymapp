import { useState, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { colors, fonts, radii, spacing } from '../theme';
import { AppText } from './AppText';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  ref?: Ref<TextInputInstance>;
}

export function TextField({ label, error, style, onFocus, onBlur, accessibilityLabel, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.root}>
      {label ? <AppText variant="caption" tone="muted">{label}</AppText> : null}
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...rest}
        accessibilityLabel={accessibilityLabel ?? label}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, !!error && styles.error, style]}
      />
      {error ? <AppText variant="label" tone="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    outlineWidth: 0,
  },
  focused: { borderColor: colors.primary },
  error: { borderColor: colors.danger },
});
