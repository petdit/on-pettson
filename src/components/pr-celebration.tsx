import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { Companion, type CompanionLevel } from '@/components/companion';
import { Confetti } from '@/components/confetti';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type PRCelebrationProps = {
  /** Number of PRs this session (>= 1). */
  count: number;
  level: CompanionLevel;
};

/** PR moment on the summary: confetti, the companion flexing, and a "Post this?" teaser. */
export function PRCelebration({ count, level }: PRCelebrationProps) {
  const theme = useTheme();
  const [postTapped, setPostTapped] = useState(false);
  return (
    <View testID="pr-celebration" style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Confetti />
      <View style={styles.row}>
        <Companion level={level} pose="flex" size={96} />
        <View style={styles.text}>
          <ThemedText type="subtitle">{count > 1 ? `${count} new PRs!` : 'New PR!'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            The bar got heavier and you did not care. Your companion is flexing on your behalf.
          </ThemedText>
        </View>
      </View>
      <ActionButton label="Post this?" testID="pr-post" variant="primary" onPress={() => setPostTapped(true)} />
      {postTapped ? (
        <ThemedText type="small" themeColor="textSecondary" testID="pr-post-coming-soon">
          Posting is coming soon. Screenshot it for now, legend.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.one,
  },
});
