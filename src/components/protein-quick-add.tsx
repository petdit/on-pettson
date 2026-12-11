import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { PROTEIN_QUICK_ADD_G, TUNING } from '@/config/tuning';
import { Spacing } from '@/constants/theme';
import { addProtein, type ProteinQuestState, useProteinToday } from '@/state/log-store';

export interface ProteinQuickAddProps {
  readonly totalG: number;
  readonly targetG: number;
  /** Quick-add amounts in grams, one button each. */
  readonly amounts: readonly number[];
  /** Today's "hit protein" quest: not in today's set, open, or done. */
  readonly quest: ProteinQuestState;
  readonly onAdd: (grams: number) => void;
}

/** Protein counter: today's "X / target g", quick-add buttons, and the hit-protein quest line. */
export function ProteinQuickAdd({ totalG, targetG, amounts, quest, onAdd }: ProteinQuickAddProps) {
  const reached = totalG >= targetG;
  return (
    <View style={styles.box} testID="protein-quick-add">
      <ThemedText type="smallBold">Protein today</ThemedText>
      <ThemedText type="subtitle" testID="protein-progress">
        {`${totalG} / ${targetG} g`}
      </ThemedText>
      {reached ? (
        <ThemedText type="small" themeColor="textSecondary" testID="protein-reached">
          Goal hit. Your muscles say thanks.
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        {amounts.map((g) => (
          <ActionButton
            key={g}
            label={`+${g} g`}
            accessibilityLabel={`Add ${g} grams of protein`}
            testID={`protein-add-${g}`}
            onPress={() => onAdd(g)}
          />
        ))}
      </View>
      {quest === 'none' ? null : (
        <ThemedText type="small" testID="protein-quest-status">
          {quest === 'done' ? `Hit protein: done +${TUNING.points.quest}` : 'Hit protein: not yet'}
        </ThemedText>
      )}
    </View>
  );
}

/** The protein counter wired to the app's event store and clock (Log tab; Today later). */
export function ProteinCounter() {
  const { totalG, targetG, quest } = useProteinToday();
  const onAdd = (grams: number) => {
    addProtein(grams).catch((err) => console.error('saving the protein add failed', err));
  };
  return <ProteinQuickAdd totalG={totalG} targetG={targetG} amounts={PROTEIN_QUICK_ADD_G} quest={quest} onAdd={onAdd} />;
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
