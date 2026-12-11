import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { EXERCISES } from '@/data/exercises';
import { useTheme } from '@/hooks/use-theme';

export type ExercisePickerProps = {
  onPick: (exerciseId: string) => void;
  onClose: () => void;
};

/** The exercise library with a name / muscle-group search filter. */
export function ExercisePicker({ onPick, onClose }: ExercisePickerProps) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = q
    ? EXERCISES.filter((e) => e.name.toLowerCase().includes(q) || e.muscleGroup.includes(q))
    : EXERCISES;

  return (
    <View style={[styles.panel, { backgroundColor: theme.backgroundElement }]} testID="exercise-picker">
      <View style={styles.header}>
        <ThemedText type="smallBold">Add exercise</ThemedText>
        <ActionButton label="Cancel" testID="exercise-picker-close" onPress={onClose} />
      </View>
      <TextInput
        testID="exercise-search"
        accessibilityLabel="Search exercises"
        placeholder="Search (e.g. squat, chest)"
        placeholderTextColor={theme.textSecondary}
        value={query}
        onChangeText={setQuery}
        autoFocus
        style={[styles.search, { color: theme.text, borderColor: theme.textSecondary }]}
      />
      {matches.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" testID="exercise-search-empty">
          Nothing by that name. Yet.
        </ThemedText>
      ) : (
        matches.map((e) => (
          <ActionButton
            key={e.id}
            testID={`exercise-option-${e.id}`}
            label={e.name}
            detail={e.muscleGroup}
            onPress={() => onPick(e.id)}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  search: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 16,
  },
});
