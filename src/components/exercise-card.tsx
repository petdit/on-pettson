import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { formatSet, parseNumberInput } from '@/components/log-format';
import { PlateCalculator } from '@/components/plate-calculator';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { exerciseById } from '@/data/exercises';
import type { ActiveExercise, ActiveSet, SetPatch } from '@/domain/activeWorkout';
import type { WorkoutSet } from '@/domain/types';
import { formatWeight, parseWeightEdit, type WeightUnit } from '@/domain/units';
import { useTheme } from '@/hooks/use-theme';
import { useUnits } from '@/state/app-settings';
import { useLastSessionSets, useWorkoutStore } from '@/state/log-store';

export type ExerciseCardProps = {
  row: ActiveExercise;
  /** Position in the workout: the testID prefix (`exercise-<index>`, `set-<index>-<set>-...`). */
  index: number;
};

/** One exercise of the active workout: its set rows with last session's numbers, and "add set". */
export function ExerciseCard({ row, index }: ExerciseCardProps) {
  const theme = useTheme();
  const lastSets = useLastSessionSets(row.exerciseId);
  const addSet = useWorkoutStore((s) => s.addSet);
  const units = useUnits();
  const name = exerciseById(row.exerciseId)?.name ?? row.exerciseId;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID={`exercise-${index}`}>
      <ThemedText type="smallBold" testID={`exercise-${index}-name`}>
        {name}
      </ThemedText>
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.setCol}>
          Set
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.lastCol}>
          Last time
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.inputCol} testID={`exercise-${index}-unit`}>
          {units}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.inputCol}>
          Reps
        </ThemedText>
        <View style={styles.platesCol} />
        <View style={styles.doneCol} />
      </View>
      {row.sets.map((set, s) => (
        <SetRow
          // Keyed by unit too: the weight draft is re-shown in the new unit after a switch.
          key={`${set.id}-${units}`}
          units={units}
          rowId={row.id}
          set={set}
          testPrefix={`set-${index}-${s}`}
          label={`${name} set ${s + 1}`}
          number={s + 1}
          last={lastSets?.[s] ?? null}
        />
      ))}
      <ActionButton label="Add set" testID={`exercise-${index}-add-set`} onPress={() => addSet(row.id)} />
    </View>
  );
}

type SetRowProps = {
  rowId: string;
  set: ActiveSet;
  testPrefix: string;
  label: string;
  number: number;
  last: WorkoutSet | null;
  units: WeightUnit;
};

function SetRow({ rowId, set, testPrefix, label, number, last, units }: SetRowProps) {
  const theme = useTheme();
  const editSet = useWorkoutStore((s) => s.editSet);
  const completeSet = useWorkoutStore((s) => s.completeSet);
  // Drafts keep in-progress typing ("62." or "") that the stored number cannot represent.
  const [weightText, setWeightText] = useState(set.weightKg === null ? '' : formatWeight(set.weightKg, units));
  const [repsText, setRepsText] = useState(set.reps === null ? '' : String(set.reps));
  // The weight the field first showed: re-typing its display keeps this exact kg (no lb drift).
  const [shownKg] = useState(set.weightKg);
  const [platesOpen, setPlatesOpen] = useState(false);

  const onChange = (field: keyof SetPatch, text: string, setText: (t: string) => void) => {
    setText(text);
    // Weight is typed in the units setting and stored in kg.
    const value = field === 'weightKg' ? parseWeightEdit(text, units, shownKg) : parseNumberInput(text);
    if (value !== undefined) editSet(rowId, set.id, { [field]: value });
  };

  const inputStyle = [styles.input, styles.inputCol, { color: theme.text, borderColor: theme.textSecondary }];
  const lastText = last ? formatSet(last.weightKg, last.reps, units) : '-';

  return (
    <View style={styles.setBlock}>
      <View style={[styles.row, set.completed ? { backgroundColor: theme.backgroundSelected } : null]}>
        <ThemedText type="small" style={styles.setCol}>
          {number}
        </ThemedText>
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={styles.lastCol}
          testID={`${testPrefix}-last`}
          accessibilityLabel={last ? `${label} last time ${lastText}` : `${label} no previous numbers`}>
          {lastText}
        </ThemedText>
        <TextInput
          testID={`${testPrefix}-weight`}
          accessibilityLabel={`${label} weight in ${units}`}
          style={inputStyle}
          value={weightText}
          onChangeText={(t) => onChange('weightKg', t, setWeightText)}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder={last ? formatWeight(last.weightKg, units) : units}
          placeholderTextColor={theme.textSecondary}
        />
        <TextInput
          testID={`${testPrefix}-reps`}
          accessibilityLabel={`${label} reps`}
          style={inputStyle}
          value={repsText}
          onChangeText={(t) => onChange('reps', t, setRepsText)}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={last ? String(last.reps) : 'reps'}
          placeholderTextColor={theme.textSecondary}
        />
        <Pressable
          testID={`${testPrefix}-plates`}
          accessibilityRole="button"
          accessibilityLabel={`Plate calculator for ${label}`}
          accessibilityState={{ expanded: platesOpen }}
          onPress={() => setPlatesOpen((o) => !o)}
          style={[styles.platesCol, styles.check, { borderColor: theme.textSecondary }]}>
          <ThemedText type="small">Plates</ThemedText>
        </Pressable>
        <Pressable
          testID={`${testPrefix}-complete`}
          accessibilityRole="checkbox"
          accessibilityLabel={`Complete ${label}`}
          accessibilityState={{ checked: set.completed }}
          onPress={() => completeSet(rowId, set.id, !set.completed)}
          style={[
            styles.doneCol,
            styles.check,
            { borderColor: theme.text, backgroundColor: set.completed ? theme.text : 'transparent' },
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            {set.completed ? '✓' : ''}
          </ThemedText>
        </Pressable>
      </View>
      {platesOpen ? (
        <PlateCalculator
          weightKg={set.weightKg ?? last?.weightKg ?? null}
          unit={units}
          onClose={() => setPlatesOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 8,
    paddingVertical: Spacing.half,
  },
  setCol: { width: 32, textAlign: 'center' },
  lastCol: { flex: 1 },
  inputCol: { width: 72 },
  doneCol: { width: 36, height: 36 },
  platesCol: { width: 56, height: 36 },
  setBlock: { gap: Spacing.one },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 16,
  },
  check: {
    borderWidth: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
