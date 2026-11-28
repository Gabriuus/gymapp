import { StyleSheet, TextInput } from 'react-native';
import { colors, fonts, radii, tabular } from '../theme';

export interface NumericFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  accessibilityLabel: string;
  /** Teclado: decimal (peso, distância, RPE), inteiro (reps) ou tempo (`m:ss`). */
  kind: 'decimal' | 'integer' | 'time';
  placeholder?: string;
  /** Borda vermelha (campo obrigatório ou inválido). */
  error?: boolean;
  /** Linha concluída: o campo some no fundo azul da linha. */
  highlighted?: boolean;
}

const KEYBOARD = { decimal: 'decimal-pad', integer: 'number-pad', time: 'numbers-and-punctuation' } as const;
const INPUT_MODE = { decimal: 'decimal', integer: 'numeric', time: 'text' } as const;

export function NumericField({ value, onChangeText, onBlur, accessibilityLabel, kind, placeholder, error = false, highlighted = false }: NumericFieldProps) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      keyboardType={KEYBOARD[kind]}
      inputMode={INPUT_MODE[kind]}
      selectTextOnFocus
      hitSlop={4}
      style={[styles.input, highlighted && styles.highlighted, error && styles.error]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    ...tabular,
    height: 36,
    minWidth: 0,
    width: '100%',
    paddingHorizontal: 4,
    textAlign: 'center',
    color: colors.text,
    fontFamily: fonts.semibold,
    fontSize: 15,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: 'transparent',
    outlineWidth: 0,
  },
  highlighted: { backgroundColor: 'transparent' },
  error: { borderColor: colors.danger },
});
