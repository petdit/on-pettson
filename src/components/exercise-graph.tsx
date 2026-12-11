import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { formatEstimateLabel } from '@/components/log-format';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { SeriesPoint } from '@/domain/history';
import type { WeightUnit } from '@/domain/units';
import { useTheme } from '@/hooks/use-theme';

// Layout of the drawing (pixels), not game numbers.
const WIDTH = 320;
const HEIGHT = 160;
const PAD = 12;
const POINT_RADIUS = 5;

/**
 * One series: the session's best est. 1RM, one point per session, oldest left. A single series
 * needs no legend; the min/max and latest values are written out as text beside it.
 */
export function ExerciseGraph({ points, unit }: { points: readonly SeriesPoint[]; unit: WeightUnit }) {
  const theme = useTheme();
  const values = points.map((p) => p.bestE1RMKg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (points.length === 1 ? WIDTH / 2 : PAD + (i * (WIDTH - 2 * PAD)) / (points.length - 1));
  // A flat series (one point, or all equal) sits mid-height.
  const y = (v: number) => (max === min ? HEIGHT / 2 : HEIGHT - PAD - ((v - min) * (HEIGHT - 2 * PAD)) / span);
  const coords = points.map((p, i) => `${x(i)},${y(p.bestE1RMKg)}`).join(' ');
  const last = points[points.length - 1];

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary">
          {`${points[0].date} to ${last.date} · low ${formatEstimateLabel(min, unit)} · high ${formatEstimateLabel(max, unit)}`}
        </ThemedText>
      </View>
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} testID="graph-svg">
        <Line x1={0} y1={HEIGHT - 1} x2={WIDTH} y2={HEIGHT - 1} stroke={theme.backgroundSelected} strokeWidth={1} />
        {points.length > 1 ? <Polyline points={coords} fill="none" stroke={theme.text} strokeWidth={2} /> : null}
        {points.map((p, i) => (
          <Circle
            key={`${p.workoutId}-${i}`}
            testID={`graph-point-${i}`}
            cx={x(i)}
            cy={y(p.bestE1RMKg)}
            r={POINT_RADIUS}
            fill={theme.text}
            stroke={theme.background}
            strokeWidth={2}
          />
        ))}
      </Svg>
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary">
          Latest
        </ThemedText>
        <ThemedText type="smallBold" testID="graph-latest">
          {formatEstimateLabel(last.bestE1RMKg, unit)}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
