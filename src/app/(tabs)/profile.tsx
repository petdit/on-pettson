import { ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { formatPoints, ledgerSourceLabel } from '@/components/points-format';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { WEIGHT_UNITS } from '@/domain/units';
import { useTheme } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { useSettingsStore } from '@/state/app-settings';
import { useInstallIdStore } from '@/state/install-id-store';
import { usePointsHistory } from '@/state/log-store';

export default function ProfileScreen() {
  const installId = useInstallIdStore((s) => s.installId);
  const today = useToday();
  const history = usePointsHistory();
  const theme = useTheme();
  const units = useSettingsStore((s) => s.units);
  const setUnits = useSettingsStore((s) => s.setUnits);
  return (
    <PlaceholderScreen name="profile" title="Profile" line="Every point you earned, receipts included.">
      <ThemedText type="small" themeColor="textSecondary" testID="today-date">
        {today}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" testID="install-id">
        {installId ?? ''}
      </ThemedText>
      {/* Units live here until M6 builds the settings screen. Stored weights stay kg. */}
      <View style={styles.units} testID="units-setting">
        <ThemedText type="smallBold">Weights in</ThemedText>
        {WEIGHT_UNITS.map((u) => (
          <ActionButton
            key={u}
            label={u}
            testID={`units-toggle-${u}`}
            variant={units === u ? 'primary' : 'plain'}
            accessibilityState={{ selected: units === u }}
            onPress={() => {
              setUnits(u).catch((err: unknown) => console.error('units setting failed', err));
            }}
          />
        ))}
      </View>
      <View testID="points-history" style={styles.history}>
        <ThemedText type="smallBold" role="heading">
          Points history
        </ThemedText>
        {history.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" testID="points-history-empty">
            No points yet. Finish a workout or a quest and the receipts start here.
          </ThemedText>
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            {history.map((line, i) => (
              <View
                key={i}
                testID={`points-history-row-${i}`}
                style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
                <View style={styles.grow}>
                  <ThemedText testID={`points-history-row-${i}-source`}>{ledgerSourceLabel(line)}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" testID={`points-history-row-${i}-date`}>
                    {line.date}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold" testID={`points-history-row-${i}-points`}>
                  {formatPoints(line.points)}
                </ThemedText>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  units: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  history: {
    flex: 1,
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  list: {
    gap: Spacing.one,
    paddingBottom: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  grow: {
    flex: 1,
  },
});
