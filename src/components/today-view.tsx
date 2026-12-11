import { Pressable, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { Companion, companionLevel } from '@/components/companion';
import { DEFAULT_COMPANION_IDENTITY, companionFlexLine, companionStatusLine } from '@/components/companion-copy';
import { Confetti } from '@/components/confetti';
import { QuestCard } from '@/components/quest-card';
import { SideMissionBar } from '@/components/side-mission-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { CompanionIdentity } from '@/domain/companion';
import type { CompanionState, NextMilestone, TodayState } from '@/domain/today';
import { useTheme } from '@/hooks/use-theme';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "2 days to the 30-day bonus (+150)"; a closing line once past the last milestone. */
export function milestoneLine(next: NextMilestone | null): string {
  if (!next) return 'Every streak bonus banked. Keep it rolling.';
  return `${plural(next.daysLeft, 'day')} to the ${next.days}-day bonus (+${next.points})`;
}

function CompanionPanel({
  companion,
  identity,
  onPress,
}: {
  companion: CompanionState;
  identity: CompanionIdentity;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const level = companionLevel(companion.level);
  const content = (
    <>
      <Companion level={level} size={96} identity={identity} />
      <View style={styles.flex}>
        <ThemedText type="smallBold">
          Swole level {level} of {companionLevel(companion.maxLevel)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" testID="companion-status">
          {companionStatusLine(companion, identity)}
        </ThemedText>
      </View>
    </>
  );
  const style = [styles.panel, { backgroundColor: theme.backgroundElement }];
  return onPress ? (
    <Pressable
      testID="companion-panel"
      accessibilityRole="button"
      accessibilityLabel="Open your companion"
      style={style}
      onPress={onPress}>
      {content}
    </Pressable>
  ) : (
    <View testID="companion-panel" style={style}>
      {content}
    </View>
  );
}

function Celebration({ level, identity }: { level: number; identity: CompanionIdentity }) {
  const theme = useTheme();
  return (
    <View testID="today-celebration" style={[styles.panel, styles.celebration, { backgroundColor: theme.backgroundElement }]}>
      <Confetti />
      <Companion level={companionLevel(level)} pose="flex" size={72} identity={identity} />
      <View style={styles.flex}>
        <ThemedText type="smallBold">All quests done!</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {companionFlexLine(identity)} Excuses: zero.
        </ThemedText>
      </View>
    </View>
  );
}

function Stat({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText type="subtitle" testID={testID}>
        {value}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

export type TodayViewProps = {
  state: TodayState;
  onQuestPress: (questId: string) => void;
  onStartWorkout: () => void;
  /** A workout is in progress: the button resumes it. */
  workoutInProgress?: boolean;
  /** Opens the companion page (without it, the panel is not pressable). */
  onCompanionPress?: () => void;
  /** Companion pick and name, for the copy that names it (neutral, unnamed by default). */
  identity?: CompanionIdentity;
};

/**
 * The Today tab, top to bottom (snapshot "Tab 1: Today"): companion panel; streak, next
 * milestone and freezes; points balance; today's quests with the all-done bonus (and the
 * celebration once all are done); the week's side mission; Start workout.
 */
export function TodayView({
  state,
  onQuestPress,
  onStartWorkout,
  workoutInProgress,
  onCompanionPress,
  identity = DEFAULT_COMPANION_IDENTITY,
}: TodayViewProps) {
  return (
    <View style={styles.page}>
      <CompanionPanel companion={state.companion} identity={identity} onPress={onCompanionPress} />

      <View style={styles.stats}>
        <Stat label={state.streak === 1 ? 'day streak' : 'days streak'} value={String(state.streak)} testID="today-streak" />
        <Stat label="freezes" value={`${state.freezes} / ${state.maxFreezes}`} testID="today-freezes" />
        <Stat label="points" value={String(state.balance)} testID="today-balance" />
      </View>
      <ThemedText type="small" themeColor="textSecondary" testID="today-milestone">
        {milestoneLine(state.nextMilestone)}
      </ThemedText>

      <View style={styles.section}>
        <ThemedText type="smallBold">Today&apos;s quests</ThemedText>
        {state.quests.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" testID="today-quests-empty">
            Drawing today&apos;s quests...
          </ThemedText>
        ) : (
          <>
            {state.quests.map((q) => (
              <QuestCard key={q.id} quest={q} onComplete={onQuestPress} />
            ))}
            <ThemedText type="small" themeColor="textSecondary" testID="today-bonus">
              {state.allDoneBonus.paid
                ? `All done bonus +${state.allDoneBonus.points} earned`
                : `All done bonus +${state.allDoneBonus.points}: ${state.questsDone} of ${state.quests.length} done`}
            </ThemedText>
          </>
        )}
        {state.allDone ? <Celebration level={state.companion.level} identity={identity} /> : null}
      </View>

      <SideMissionBar mission={state.sideMission} />

      <ActionButton
        label={workoutInProgress ? 'Resume workout' : 'Start workout'}
        testID="start-workout"
        variant="primary"
        onPress={onStartWorkout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: 16,
    padding: Spacing.three,
  },
  celebration: {
    overflow: 'hidden',
  },
  flex: {
    flex: 1,
    gap: Spacing.one,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  section: {
    gap: Spacing.two,
  },
});
