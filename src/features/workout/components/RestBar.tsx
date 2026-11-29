import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { restRemainingSeconds } from '@/domain/rest';
import { formatDuration } from '@/domain/units';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import { AppText, Button } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

export interface RestBarProps {
  restEndsAt: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** Chamado uma vez quando a contagem chega a zero, com o fim que expirou. */
  onExpired: (restEndsAt: string) => void;
  /** Relógio fixo para testes; sem ele, a barra atualiza 4x por segundo. */
  now?: () => Date;
}

/** Spec §8: o tempo exibido é sempre `rest_ends_at − agora`, então sobrevive a fechar/recarregar o app. */
export function RestBar({ restEndsAt, onAdjust, onSkip, onExpired, now }: RestBarProps) {
  const notifier = useRestNotifier();
  const tick = useNow(250, !now);
  const current = now ? now() : tick;
  const remaining = restRemainingSeconds(restEndsAt, current);

  // Total da barra de progresso: o tempo restante quando este fim apareceu (−15/+15 recomeça a barra).
  const [span, setSpan] = useState({ endsAt: restEndsAt, total: Math.max(remaining, 1) });
  if (span.endsAt !== restEndsAt) setSpan({ endsAt: restEndsAt, total: Math.max(remaining, 1) });
  const progress = Math.min(1, remaining / span.total);

  const firedFor = useRef<string | null>(null);
  useEffect(() => {
    if (remaining === 0 && firedFor.current !== restEndsAt) {
      firedFor.current = restEndsAt;
      onExpired(restEndsAt);
    }
  });

  // Ainda dentro do toque: na web, destrava o som e pede a permissão de notificação.
  const adjust = (delta: number) => {
    notifier.prepare();
    onAdjust(delta);
  };

  return (
    <View style={styles.root}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
      </View>
      <View style={styles.row}>
        <View style={styles.time}>
          <AppText variant="caption" tone="muted">Descanso</AppText>
          <AppText variant="display" tone="primary" tabular>{formatDuration(remaining)}</AppText>
        </View>
        <Button label="−15s" variant="secondary" size="sm" accessibilityLabel="Menos 15 segundos" onPress={() => adjust(-15)} />
        <Button label="+15s" variant="secondary" size="sm" accessibilityLabel="Mais 15 segundos" onPress={() => adjust(15)} />
        <Button label="Pular" size="sm" accessibilityLabel="Pular descanso" onPress={onSkip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.surfaceAlt },
  track: { height: 3, backgroundColor: colors.surfaceAlt },
  fill: { height: 3, backgroundColor: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, width: '100%', maxWidth: 720, alignSelf: 'center' },
  time: { flex: 1 },
});
