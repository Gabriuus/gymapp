import { useState } from 'react';
import type { UnitSystem } from '@/domain/types';
import type { SetField } from '@/domain/validation';
import { NumericField } from '@/ui/components';
import { commitFieldInput, fieldKind, formatFieldValue } from '../set-fields';

export interface FieldCellProps {
  field: SetField;
  /** Valor armazenado (kg, metros, segundos). */
  value: number | null;
  unit: UnitSystem;
  accessibilityLabel: string;
  placeholder?: string;
  error?: boolean;
  completed?: boolean;
  /** Valor convertido, chamado ao sair do campo e só se mudou. */
  onCommit: (value: number | null) => void;
  /** Texto ainda não gravado (`undefined` depois de gravar). Permite ao ✓ usar o que está digitado. */
  onDraftChange?: (text: string | undefined) => void;
}

/**
 * Fora de edição mostra o valor gravado (vindo do repositório). Enquanto o usuário digita, mostra o
 * rascunho. Ao sair, converte e grava; texto inválido fica vermelho e continua no campo.
 */
export function FieldCell({ field, value, unit, accessibilityLabel, placeholder = '', error = false, completed = false, onCommit, onDraftChange }: FieldCellProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (draft === null) return;
    const result = commitFieldInput(field, draft, value, unit);
    if (!result.ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(null);
    onDraftChange?.(undefined);
    if (result.changed) onCommit(result.value);
  };

  return (
    <NumericField
      value={draft ?? formatFieldValue(field, value, unit)}
      kind={fieldKind(field)}
      placeholder={placeholder}
      accessibilityLabel={accessibilityLabel}
      error={error || invalid}
      highlighted={completed}
      onChangeText={(text) => {
        setDraft(text);
        setInvalid(false);
        onDraftChange?.(text);
      }}
      onBlur={commit}
    />
  );
}
