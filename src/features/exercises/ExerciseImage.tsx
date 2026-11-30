import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import { colors, radii } from '@/ui/theme';
import { resolveExerciseImage } from './exercise-image';

export interface ExerciseImageProps {
  url: string | null;
  width: DimensionValue;
  height: number;
  accessibilityLabel: string;
}

/** Imagem do exercício ou, sem imagem (ou se falhar ao carregar), um ícone neutro do mesmo tamanho. */
export function ExerciseImage({ url, width, height, accessibilityLabel }: ExerciseImageProps) {
  const [failed, setFailed] = useState(false);
  const source = failed ? null : resolveExerciseImage(url);
  return (
    <View style={[styles.box, { width, height }]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {source ? (
        <Image source={{ uri: source }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} onError={() => setFailed(true)} />
      ) : (
        <Ionicons name="barbell-outline" size={Math.min(Math.round(height * 0.5), 48)} color={colors.textFaint} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radii.control, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
