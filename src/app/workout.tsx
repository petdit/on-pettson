import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ExerciseCard } from '@/components/exercise-card';
import { ExercisePicker } from '@/components/exercise-picker';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { RestOverlay } from '@/components/rest-overlay';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useWorkoutStore } from '@/state/log-store';

/** The active workout: set rows, add set / exercise, rest timer, finish -> summary. */
export default function WorkoutScreen() {
  const router = useRouter();
  const active = useWorkoutStore((s) => s.active);
  const hydrated = useWorkoutStore((s) => s.hydrated);
  const rest = useWorkoutStore((s) => s.rest);
  const dismissRest = useWorkoutStore((s) => s.dismissRest);
  const addExercise = useWorkoutStore((s) => s.addExercise);
  const finish = useWorkoutStore((s) => s.finish);
  const [picking, setPicking] = useState(false);
  const [finishError, setFinishError] = useState(false);
  const [finishing, setFinishing] = useState(false);

  if (!active) {
    return (
      <PlaceholderScreen
        name="workout"
        title="Workout"
        line={hydrated ? 'No workout going right now. Start one from the Log.' : 'Loading...'}>
        {hydrated ? (
          <View testID="workout-none">
            <ActionButton label="Go to Log" testID="workout-go-log" onPress={() => router.dismissTo('/log')} />
          </View>
        ) : null}
      </PlaceholderScreen>
    );
  }

  const onFinish = async () => {
    setFinishError(false);
    setFinishing(true);
    try {
      const event = await finish();
      if (event) router.replace({ pathname: '/summary', params: { id: event.id ?? '' } });
      else setFinishError(true);
    } finally {
      setFinishing(false);
    }
  };

  return (
    <PlaceholderScreen
      name="workout"
      title={active.name}
      line="Tap the box when a set is done. Numbers on the left are last time's."
      overlay={rest ? <RestOverlay key={rest.startedAt} rest={rest} onDismiss={dismissRest} /> : null}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {active.exercises.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" testID="workout-empty">
            Empty canvas. Add an exercise to get going.
          </ThemedText>
        ) : null}
        {active.exercises.map((row, i) => (
          <ExerciseCard key={row.id} row={row} index={i} />
        ))}
        {picking ? (
          <ExercisePicker
            onPick={(id) => {
              addExercise(id);
              setPicking(false);
            }}
            onClose={() => setPicking(false)}
          />
        ) : (
          <ActionButton label="Add exercise" testID="add-exercise" onPress={() => setPicking(true)} />
        )}
        {finishError ? (
          <ThemedText type="small" testID="finish-error" accessibilityLiveRegion="polite">
            Complete at least one set with reps first. Nice try though.
          </ThemedText>
        ) : null}
        <ActionButton
          label="Finish workout"
          testID="finish-workout"
          variant="primary"
          disabled={finishing}
          onPress={onFinish}
        />
      </ScrollView>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
});
