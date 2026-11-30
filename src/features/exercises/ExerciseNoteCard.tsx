import { useEffect, useState } from 'react';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Card, TextField } from '@/ui/components';

type Message = { text: string; tone: 'success' | 'danger' };

/** Spec §16.1: nota pessoal fixa do exercício; aparece em destaque em todo treino. */
export function ExerciseNoteCard({ exerciseId }: { exerciseId: string }) {
  const { repos } = useData();
  const saved = useLiveQuery((r) => r.exerciseNotes.get(exerciseId), [exerciseId]).data ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  // Nota mudou no banco (gravação ou sync): o campo volta a mostrar o valor salvo.
  useEffect(() => setDraft(null), [saved]);

  const save = async () => {
    if (draft === null || draft.trim() === saved) return;
    try {
      await repos.exerciseNotes.set(exerciseId, draft);
      setMessage({ text: 'Nota salva.', tone: 'success' });
    } catch {
      setMessage({ text: 'Não foi possível salvar a nota.', tone: 'danger' });
    }
  };

  return (
    <Card>
      <AppText variant="caption" tone="muted">Minha nota</AppText>
      <AppText tone="faint">Aparece sempre que este exercício entra num treino.</AppText>
      <TextField
        accessibilityLabel="Minha nota"
        placeholder="Ex.: banco no furo 3, pegada fechada"
        value={draft ?? saved}
        onChangeText={(text) => {
          setDraft(text);
          setMessage(null);
        }}
        onBlur={() => void save()}
        multiline
      />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </Card>
  );
}
