import { useLocalSearchParams, useRouter } from 'expo-router';

import { ActionButton } from '@/components/action-button';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedText } from '@/components/themed-text';
import { useWorkoutStore } from '@/state/log-store';

// Stub: M2 chunk 4 replaces this with the real summary (volume, PRs, time, points).
export default function SummaryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const lastFinishedId = useWorkoutStore((s) => s.lastFinishedId);
  const id = (typeof params.id === 'string' && params.id) || lastFinishedId || '';
  return (
    <PlaceholderScreen name="summary" title="Workout done" line="The full rundown lands here soon. You showed up.">
      <ThemedText type="small" themeColor="textSecondary" testID="summary-workout-id">
        {id}
      </ThemedText>
      <ActionButton label="Back to Log" testID="summary-back" onPress={() => router.dismissTo('/log')} />
    </PlaceholderScreen>
  );
}
