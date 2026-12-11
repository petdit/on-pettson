import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { PLATE_CALC_MAX, PLATE_SETUP } from '@/config/tuning';
import { Spacing } from '@/constants/theme';
import { calculatePlates } from '@/domain/plates';
import { formatWeight, type WeightUnit } from '@/domain/units';
import { useTheme } from '@/hooks/use-theme';

export type PlateCalculatorProps = {
  /** The set's weight, stored kg (null: nothing typed and no last time). */
  weightKg: number | null;
  unit: WeightUnit;
  onClose: () => void;
};

/** "25 + 15" (plates in the display unit, heaviest first). */
const plateList = (plates: readonly number[]) => plates.map(String).join(' + ');

/** Per-side plates for one set's weight, in the units setting (bar and plates from tuning). */
export function PlateCalculator({ weightKg, unit, onClose }: PlateCalculatorProps) {
  const theme = useTheme();
  const setup = PLATE_SETUP[unit];
  const max = PLATE_CALC_MAX[unit];
  // Work on the number the user sees (rounded like the display), not the unrounded conversion.
  const target = weightKg === null ? null : Number(formatWeight(weightKg, unit));

  let message: string | null = null;
  let perSide: readonly number[] | null = null;
  if (target === null) {
    message = 'Type a weight in the set first, then the plates show up here.';
  } else if (target > max) {
    message = `Over ${max} ${unit}? No bar survives that. Check the number.`;
  } else {
    const result = calculatePlates(target, setup);
    if (result.kind === 'below_bar') {
      message = `That's lighter than the ${result.bar} ${unit} bar. Grab dumbbells or a lighter bar.`;
    } else {
      perSide = result.perSide;
      if (result.kind === 'not_reachable') {
        message = `${target} ${unit} can't be loaded with these plates. Nearest: ${result.total} ${unit}.`;
      }
    }
  }

  return (
    <View testID="plates-panel" style={[styles.panel, { borderColor: theme.textSecondary }]}>
      <View style={styles.header}>
        <ThemedText type="smallBold" testID="plates-target">
          {target === null ? 'Plate calculator' : `Plates for ${target} ${unit}`}
        </ThemedText>
        <ActionButton label="Close" testID="plates-close" onPress={onClose} />
      </View>
      {message ? (
        <ThemedText type="small" testID="plates-message" accessibilityLiveRegion="polite">
          {message}
        </ThemedText>
      ) : null}
      {perSide ? (
        <>
          <ThemedText testID="plates-per-side">
            {perSide.length === 0 ? 'Per side: nothing, just the bar' : `Per side: ${plateList(perSide)}`}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" testID="plates-bar">
            {`Bar: ${setup.bar} ${unit}`}
          </ThemedText>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
