import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ExerciseGraph } from '@/components/exercise-graph';
import { formatSet } from '@/components/log-format';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { exerciseById } from '@/data/exercises';
import { monthGrid, monthOf, shiftMonth, type MonthRef } from '@/domain/history';
import type { LocalDate } from '@/domain/types';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/platform/clock';
import { useUnits } from '@/state/app-settings';
import { useExerciseSeries, useLoggedExercises, usePRHistory, useWorkoutsByDate } from '@/state/history-store';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_HEADS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const exerciseName = (id: string): string => exerciseById(id)?.name ?? id;

/** Log history: month calendar of workouts, a per-exercise graph, and every PR. */
export default function HistoryScreen() {
  const router = useRouter();
  const theme = useTheme();
  const units = useUnits();
  const byDate = useWorkoutsByDate();
  const exercises = useLoggedExercises();
  const prs = usePRHistory();
  const [month, setMonth] = useState<MonthRef>(() => monthOf(now()));
  const [day, setDay] = useState<LocalDate | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const exerciseId = picked ?? exercises[0] ?? null;
  const series = useExerciseSeries(exerciseId);
  const weeks = useMemo(() => monthGrid(month), [month]);
  const dayWorkouts = day ? (byDate.get(day) ?? []) : [];

  return (
    <PlaceholderScreen name="history" title="History" line="Receipts. Every rep you logged, right here.">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID="calendar">
          <View style={styles.row}>
            <ActionButton label="<" accessibilityLabel="Previous month" testID="calendar-prev" onPress={() => setMonth(shiftMonth(month, -1))} />
            <ThemedText type="smallBold" testID="calendar-month">
              {`${MONTH_NAMES[month.month - 1]} ${month.year}`}
            </ThemedText>
            <ActionButton label=">" accessibilityLabel="Next month" testID="calendar-next" onPress={() => setMonth(shiftMonth(month, 1))} />
          </View>
          <View style={styles.week}>
            {WEEKDAY_HEADS.map((h) => (
              <ThemedText key={h} type="small" themeColor="textSecondary" style={styles.cellText}>
                {h}
              </ThemedText>
            ))}
          </View>
          {weeks.map((week, w) => (
            <View key={w} style={styles.week}>
              {week.map((date, i) => {
                if (date === null) return <View key={i} style={styles.cell} />;
                const marked = byDate.has(date);
                const selected = date === day;
                return (
                  <Pressable
                    key={date}
                    testID={`calendar-day-${date}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${date}${marked ? ', workout logged' : ''}`}
                    accessibilityState={{ selected }}
                    onPress={() => setDay(date)}
                    style={[styles.cell, selected ? { backgroundColor: theme.backgroundSelected } : null]}>
                    <ThemedText type="small" style={styles.dayNumber}>
                      {String(Number(date.slice(8)))}
                    </ThemedText>
                    {marked ? (
                      <View testID={`calendar-mark-${date}`} style={[styles.mark, { backgroundColor: theme.text }]} />
                    ) : (
                      <View style={styles.markSpace} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {day ? (
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID="history-day">
            <ThemedText type="smallBold" testID="history-day-date">
              {day}
            </ThemedText>
            {dayWorkouts.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary" testID="history-day-empty">
                Nothing logged. Rest days count too.
              </ThemedText>
            ) : (
              dayWorkouts.map((w, i) => (
                <View key={w.id ?? i} testID={`history-day-workout-${i}`} style={styles.section}>
                  <ThemedText>{w.name ?? 'Workout'}</ThemedText>
                  {w.sets.map((s, j) => (
                    <ThemedText key={j} type="small" themeColor="textSecondary" testID={`history-day-set-${i}-${j}`}>
                      {`${exerciseName(s.exerciseId)}: ${formatSet(s.weightKg, s.reps, units)}`}
                    </ThemedText>
                  ))}
                </View>
              ))
            )}
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Tap a day to see what went down.
          </ThemedText>
        )}

        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID="graph">
          <ThemedText type="smallBold" testID="graph-title">
            {exerciseId ? `${exerciseName(exerciseId)}: best est. 1RM per session (${units})` : 'Progress graph'}
          </ThemedText>
          {exerciseId === null ? (
            <ThemedText type="small" themeColor="textSecondary" testID="graph-empty">
              No lifts logged yet. The graph is waiting.
            </ThemedText>
          ) : (
            <>
              <View style={styles.wrapRow}>
                {exercises.map((id) => (
                  <ActionButton
                    key={id}
                    label={exerciseName(id)}
                    testID={`graph-exercise-${id}`}
                    variant={id === exerciseId ? 'primary' : 'plain'}
                    accessibilityState={{ selected: id === exerciseId }}
                    onPress={() => setPicked(id)}
                  />
                ))}
              </View>
              {series.length > 0 ? <ExerciseGraph points={series} unit={units} /> : null}
            </>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]} testID="pr-list">
          <ThemedText type="smallBold">PRs</ThemedText>
          {prs.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" testID="prs-empty">
              No PRs yet. Your first session of a lift sets the bar; the next one tries to beat it.
            </ThemedText>
          ) : (
            prs.map((p, i) => (
              <View key={`${p.workoutId}-${p.exerciseId}`} style={styles.row} testID={`pr-row-${i}`}>
                <ThemedText type="small" themeColor="textSecondary">
                  {p.date}
                </ThemedText>
                <ThemedText style={styles.grow}>{exerciseName(p.exerciseId)}</ThemedText>
                <ThemedText type="small">{formatSet(p.set.weightKg, p.set.reps, units)}</ThemedText>
              </View>
            ))
          )}
        </View>

        <ActionButton label="Back to Log" testID="history-back" onPress={() => router.dismissTo('/log')} />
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
  section: {
    gap: Spacing.half,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  week: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.one,
    borderRadius: 8,
  },
  cellText: {
    flex: 1,
    textAlign: 'center',
  },
  dayNumber: {
    textAlign: 'center',
  },
  mark: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
  markSpace: {
    height: 8,
  },
  grow: {
    flex: 1,
  },
});
