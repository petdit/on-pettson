import { StyleSheet, View } from 'react-native';

import { sideMissionName } from '@/components/points-format';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { SideMissionProgress } from '@/domain/today';
import { useTheme } from '@/hooks/use-theme';

const FILL = '#3DDC84';

/** The week's side mission: name, payout, "progress / target" and a bar. Null: none saved yet. */
export function SideMissionBar({ mission }: { mission: SideMissionProgress | null }) {
  const theme = useTheme();
  if (!mission) {
    return (
      <View testID="side-mission" style={styles.box}>
        <ThemedText type="small" themeColor="textSecondary">
          No side mission this week yet.
        </ThemedText>
      </View>
    );
  }
  const shown = Math.min(mission.progress, mission.target);
  const pct = mission.target > 0 ? (shown / mission.target) * 100 : 0;
  return (
    <View testID="side-mission" style={styles.box}>
      <View style={styles.row}>
        <ThemedText type="smallBold" style={styles.name}>
          Side mission: {sideMissionName(mission.id)} (+{mission.points})
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" testID="side-mission-progress">
          {shown} / {mission.target}
          {mission.done ? ' done' : ''}
        </ThemedText>
      </View>
      <View
        testID="side-mission-bar"
        accessibilityRole="progressbar"
        accessibilityLabel={`Side mission: ${sideMissionName(mission.id)}`}
        accessibilityValue={{ min: 0, max: mission.target, now: shown }}
        style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: FILL,
  },
});
