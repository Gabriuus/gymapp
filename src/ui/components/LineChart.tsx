import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { colors, spacing } from '../theme';
import { AppText } from './AppText';

export interface LineChartProps {
  /** Um valor por treino, do mais antigo ao mais recente. */
  values: number[];
  formatValue: (value: number) => string;
  height?: number;
}

const PAD = 12;

export function LineChart({ values, formatValue, height = 160 }: LineChartProps) {
  const [width, setWidth] = useState(0);

  if (values.length < 2) {
    return (
      <View style={[styles.empty, { height }]}>
        {values.length === 1 && <AppText variant="title" tabular>{formatValue(values[0])}</AppText>}
        <AppText tone="muted" center>Treine mais vezes para ver o gráfico</AppText>
      </View>
    );
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const innerW = Math.max(0, width - PAD * 2);
  const innerH = height - PAD * 2;
  const points = values.map((v, i) => ({
    x: PAD + (values.length === 1 ? innerW / 2 : (innerW * i) / (values.length - 1)),
    y: PAD + innerH - ((v - min) / span) * innerH,
  }));

  return (
    <View style={styles.root}>
      <View style={styles.axis}>
        <AppText variant="label" tone="muted" tabular>{formatValue(max)}</AppText>
        <AppText variant="label" tone="muted" tabular>{formatValue(min)}</AppText>
      </View>
      <View testID="line-chart" style={[styles.plot, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={height}>
            <Line x1={PAD} y1={PAD} x2={width - PAD} y2={PAD} stroke={colors.surfaceAlt} strokeWidth={1} />
            <Line x1={PAD} y1={height - PAD} x2={width - PAD} y2={height - PAD} stroke={colors.surfaceAlt} strokeWidth={1} />
            <Polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={colors.primary} strokeWidth={2.5} />
            {points.map((p, i) => (
              <Circle key={i} testID="line-chart-point" cx={p.x} cy={p.y} r={i === points.length - 1 ? 5 : 3.5} fill={colors.primary} />
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: spacing.sm },
  axis: { justifyContent: 'space-between', paddingVertical: 4 },
  plot: { flex: 1 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
