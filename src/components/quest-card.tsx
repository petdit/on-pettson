import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TUNING } from '@/config/tuning';
import { Spacing } from '@/constants/theme';
import { QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT } from '@/data/quests';
import type { TodayQuest } from '@/domain/today';
import { useTheme } from '@/hooks/use-theme';

/** The second line of an open quest: how it gets ticked. */
function openHint(quest: TodayQuest): string {
  switch (quest.id) {
    case QUEST_LOG_WORKOUT:
      return 'Ticks itself when you finish a workout';
    case QUEST_HIT_PROTEIN:
      return 'Ticks itself when you hit your protein';
    case QUEST_DOWNLOADED_APP:
      return 'Ticks itself on day one';
    default:
      return 'Tap when done. Honor system.';
  }
}

export type QuestCardProps = {
  quest: TodayQuest;
  /** Called on a tap of an open honor-system quest; auto and done quests are not pressable. */
  onComplete: (questId: string) => void;
};

/** One of today's quests. testID `quest-<id>`. */
export function QuestCard({ quest, onComplete }: QuestCardProps) {
  const theme = useTheme();
  const status = quest.done ? `Done +${TUNING.points.quest}` : openHint(quest);
  const body = (
    <>
      <ThemedText type="smallBold">
        {quest.done ? '[x] ' : '[ ] '}
        {quest.title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {status}
      </ThemedText>
    </>
  );
  const style = [styles.card, { backgroundColor: quest.done ? theme.backgroundSelected : theme.backgroundElement }];
  if (quest.auto || quest.done) {
    return (
      <View testID={`quest-${quest.id}`} style={style} accessibilityState={{ checked: quest.done }}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={`quest-${quest.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}: tap when done`}
      accessibilityState={{ checked: false }}
      style={style}
      onPress={() => onComplete(quest.id)}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.half,
  },
});
