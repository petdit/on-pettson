import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { formatCountdown } from '@/components/log-format';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/platform/clock';
import type { RestTimer } from '@/state/workout-store';

/** Clock re-read interval for the countdown display. */
const TICK_MS = 250;

export type RestOverlayProps = {
  rest: RestTimer;
  onDismiss: () => void;
};

/**
 * Rest countdown over the workout. Time comes from the app clock (so Playwright's page.clock
 * drives it); closes itself at zero, or on Skip. Mount with `key={rest.startedAt}`.
 */
export function RestOverlay({ rest, onDismiss }: RestOverlayProps) {
  const theme = useTheme();
  const endsAt = Date.parse(rest.startedAt) + rest.seconds * 1000;
  const [nowMs, setNowMs] = useState(() => now().getTime());

  useEffect(() => {
    const id = setInterval(() => {
      const t = now().getTime();
      setNowMs(t);
      if (t >= endsAt) onDismiss();
    }, TICK_MS);
    return () => clearInterval(id);
  }, [endsAt, onDismiss]);

  const remaining = Math.min(rest.seconds, Math.max(0, (endsAt - nowMs) / 1000));

  return (
    <View style={styles.backdrop} testID="rest-overlay" accessibilityViewIsModal>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="smallBold">Rest</ThemedText>
        <ThemedText type="title" testID="rest-remaining" accessibilityLiveRegion="polite">
          {formatCountdown(remaining)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Catch your breath. The bar is not going anywhere.
        </ThemedText>
        <ActionButton label="Skip rest" testID="rest-skip" variant="primary" onPress={onDismiss} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    borderRadius: 16,
    padding: Spacing.four,
    gap: Spacing.two,
    alignItems: 'center',
    minWidth: 260,
  },
});
