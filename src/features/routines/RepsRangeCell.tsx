import { useState } from 'react';
import { NumericField } from '@/ui/components';
import { formatRepsRange, parseRepsRange } from './reps-range';

export interface RepsRangeCellProps {
  min: number | null;
  max: number | null;
  accessibilityLabel: string;
  onCommit: (min: number | null, max: number | null) => void;
}

/**
 * Reps da rotina: um número ou uma faixa ("8-12"). Grava ao sair do campo e só se mudou;
 * texto inválido fica vermelho e continua no campo, como nas outras células.
 */
export function RepsRangeCell({ min, max, accessibilityLabel, onCommit }: RepsRangeCellProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseRepsRange(draft);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(null);
    if (parsed.min !== min || parsed.max !== max) onCommit(parsed.min, parsed.max);
  };

  return (
    <NumericField
      value={draft ?? formatRepsRange(min, max)}
      // 'time' abre o teclado com pontuação, necessário para o hífen da faixa.
      kind="time"
      placeholder="—"
      accessibilityLabel={accessibilityLabel}
      error={invalid}
      onChangeText={(text) => {
        setDraft(text);
        setInvalid(false);
      }}
      onBlur={commit}
    />
  );
}
