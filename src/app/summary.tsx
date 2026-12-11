import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { companionLevel } from '@/components/companion';
import { formatDuration, formatEstimateLabel, formatSet, formatWeightLabel } from '@/components/log-format';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { formatPoints, ledgerSourceLabel } from '@/components/points-format';
import { PRCelebration } from '@/components/pr-celebration';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { exerciseById } from '@/data/exercises';
import { epley1RM } from '@/domain/prs';
import type { WorkoutSet } from '@/domain/types';
import { useTheme } from '@/hooks/use-theme';
import { useCompanionIdentity, useUnits } from '@/state/app-settings';
import { useSwoleLevel, useWorkoutStore, useWorkoutSummary } from '@/state/log-store';

/** The session's best set of an exercise by estimated 1RM (the set that made the PR). */
function bestSet(sets: readonly WorkoutSet[], exerciseId: string): WorkoutSet | undefined {
  let best: WorkoutSet | undefined;
  for (const s of sets) {
    if (s.exerciseId !== exerciseId) continue;
    if (!best || epley1RM(s.weightKg, s.reps) > epley1RM(best.weightKg, best.reps)) best = s;
  }
  return best;
}

export default function SummaryScreen() {
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const lastFinishedId = useWorkoutStore((s) => s.lastFinishedId);
  const id = (typeof params.id === 'string' && params.id) || lastFinishedId || '';
  const summary = useWorkoutSummary(id || null);
  const level = companionLevel(useSwoleLevel());
  const units = useUnits();
  const identity = useCompanionIdentity();

  const workoutLine = summary?.points.find((l) => l.source === 'workout');
  const otherLines = summary?.points.filter((l) => l.source !== 'workout') ?? [];

  return (
    <PlaceholderScreen name="summary" title="Workout done" line="You showed up. Here is the damage.">
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="small" themeColor="textSecondary" testID="summary-workout-id">
          {id}
        </ThemedText>

        {summary === null ? (
          <ThemedText testID="summary-missing" themeColor="textSecondary">
            Could not find that workout. The gains are real anyway.
          </ThemedText>
        ) : (
          <>
            {summary.prs.length > 0 ? <PRCelebration count={summary.prs.length} level={level} identity={identity} /> : null}

            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.row}>
                <ThemedText type="smallBold">Volume</ThemedText>
                <ThemedText testID="summary-volume">{formatWeightLabel(summary.volumeKg, units)}</ThemedText>
              </View>
              <View style={styles.row}>
                <ThemedText type="smallBold">Time</ThemedText>
                <ThemedText testID="summary-time">{formatDuration(summary.durationMs)}</ThemedText>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID="summary-prs">
              <ThemedText type="smallBold">PRs</ThemedText>
              {summary.prs.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary" testID="summary-prs-none">
                  No PRs this time. Baselines are how PRs start.
                </ThemedText>
              ) : (
                summary.prs.map((exerciseId) => {
                  const set = bestSet(summary.workout.sets, exerciseId);
                  const awarded = summary.points.some((l) => l.source === 'pr' && l.ref === exerciseId);
                  return (
                    <View key={exerciseId} style={styles.row} testID={`summary-pr-${exerciseId}`}>
                      <View style={styles.grow}>
                        <ThemedText>{exerciseById(exerciseId)?.name ?? exerciseId}</ThemedText>
                        {set ? (
                          <ThemedText type="small" themeColor="textSecondary">
                            {`New best: ${formatSet(set.weightKg, set.reps, units)} (est. 1RM ${formatEstimateLabel(epley1RM(set.weightKg, set.reps), units)})`}
                          </ThemedText>
                        ) : null}
                      </View>
                      {awarded ? null : (
                        <ThemedText type="small" themeColor="textSecondary">
                          daily PR points maxed
                        </ThemedText>
                      )}
                    </View>
                  );
                })
              )}
            </View>

            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold">Points</ThemedText>
              <View style={styles.row}>
                <ThemedText>Workout</ThemedText>
                <ThemedText testID="summary-workout-points">
                  {workoutLine ? formatPoints(workoutLine.points) : '+0 (already logged today)'}
                </ThemedText>
              </View>
              {otherLines.map((l, i) => (
                <View key={i} style={styles.row} testID={`summary-points-line-${i}`}>
                  <ThemedText>{ledgerSourceLabel(l)}</ThemedText>
                  <ThemedText>{formatPoints(l.points)}</ThemedText>
                </View>
              ))}
              <View style={styles.row}>
                <ThemedText type="smallBold">Total</ThemedText>
                <ThemedText type="smallBold" testID="summary-points-total">
                  {formatPoints(summary.totalPoints)}
                </ThemedText>
              </View>
            </View>
          </>
        )}

        <ActionButton label="Back to Log" testID="summary-back" onPress={() => router.dismissTo('/log')} />
      </ScrollView>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.two,
    paddingBottom: Spacing.four,
  },
  card: {
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  grow: {
    flex: 1,
  },
});
