import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { TodayView } from '@/components/today-view';
import { useCompanionIdentity } from '@/state/app-settings';
import { useWorkoutStore } from '@/state/log-store';
import { completeQuest, useTodayState } from '@/state/today-store';

/**
 * Today (home): the companion, streak, points, today's quests and the week's side mission, all
 * derived by the domain from the event log (src/state/today-store.ts). Honor quests complete on
 * tap; the companion panel opens the companion page; Start workout opens a session in the Log flow (or resumes the one in progress).
 */
export default function TodayScreen() {
  const router = useRouter();
  const state = useTodayState();
  const inProgress = useWorkoutStore((s) => s.active !== null);
  const identity = useCompanionIdentity();

  const onQuestPress = (questId: string) => {
    completeQuest(questId).catch((err) => console.error('saving the quest failed', err));
  };

  const onStartWorkout = async () => {
    const workouts = useWorkoutStore.getState();
    // Read a saved in-progress workout first, so a start never replaces it unseen.
    if (!workouts.hydrated) await workouts.hydrate();
    if (useWorkoutStore.getState().active === null) useWorkoutStore.getState().startEmpty();
    router.push('/workout');
  };

  return (
    <PlaceholderScreen name="today" title="Today" line="Show up, tick things off, get swole. Excuses do not count.">
      <ScrollView>
        <TodayView
          state={state}
          onQuestPress={onQuestPress}
          onStartWorkout={() => {
            onStartWorkout().catch((err) => console.error('starting the workout failed', err));
          }}
          workoutInProgress={inProgress}
          identity={identity}
          onCompanionPress={() => router.push('/companion')}
        />
      </ScrollView>
    </PlaceholderScreen>
  );
}
