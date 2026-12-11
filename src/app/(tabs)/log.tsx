import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { formatWeightLabel } from '@/components/log-format';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ProteinCounter } from '@/components/protein-quick-add';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { TEMPLATES } from '@/data/templates';
import { USER_TEMPLATE_DAY_ID } from '@/domain/userTemplates';
import { useUnits } from '@/state/app-settings';
import { useUserTemplates } from '@/state/app-templates';
import { useEventStore, useRecentWorkouts, useWorkoutStore } from '@/state/log-store';

/**
 * Log home: the protein counter; resume the in-progress workout, or start one (template -> day,
 * repeat last, empty); and the recent workouts list. The start actions replace an in-progress workout, so they are
 * only offered when none is in progress (resume or discard it first).
 */
export default function LogScreen() {
  const router = useRouter();
  const active = useWorkoutStore((s) => s.active);
  const startFromTemplate = useWorkoutStore((s) => s.startFromTemplate);
  const startEmpty = useWorkoutStore((s) => s.startEmpty);
  const repeatLast = useWorkoutStore((s) => s.repeatLast);
  const discard = useWorkoutStore((s) => s.discard);
  const recent = useRecentWorkouts();
  const userTemplates = useUserTemplates();
  const units = useUnits();
  const [pickedTemplate, setPickedTemplate] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const openWorkout = () => router.push('/workout');

  const onRepeatLast = async () => {
    await useEventStore.getState().load(); // repeatLast reads the event log
    if (repeatLast()) openWorkout();
  };

  const onDiscard = () => {
    discard();
    setConfirmDiscard(false);
  };

  const template = TEMPLATES.find((t) => t.id === pickedTemplate) ?? null;

  return (
    <PlaceholderScreen name="log" title="Log" line="Pick a plan, or freestyle it. The barbell will not lift itself.">
      <ScrollView contentContainerStyle={styles.content}>
        <ProteinCounter />
        {active ? (
          <View style={styles.section} testID="workout-in-progress">
            <ThemedText type="smallBold">Workout in progress: {active.name}</ThemedText>
            <ActionButton label="Resume workout" testID="resume-workout" variant="primary" onPress={openWorkout} />
            {confirmDiscard ? (
              <View style={styles.row}>
                <ActionButton label="Yes, toss it" testID="discard-confirm" onPress={onDiscard} />
                <ActionButton label="Keep it" testID="discard-cancel" onPress={() => setConfirmDiscard(false)} />
              </View>
            ) : (
              <ActionButton label="Discard workout" testID="discard-workout" onPress={() => setConfirmDiscard(true)} />
            )}
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <ThemedText type="smallBold">Start from a template</ThemedText>
              {TEMPLATES.map((t) => (
                <ActionButton
                  key={t.id}
                  testID={`template-${t.id}`}
                  label={t.name}
                  detail={t.days.map((d) => d.name).join(' / ')}
                  variant={t.id === pickedTemplate ? 'primary' : 'plain'}
                  accessibilityState={{ selected: t.id === pickedTemplate }}
                  onPress={() => setPickedTemplate(t.id === pickedTemplate ? null : t.id)}
                />
              ))}
              {template ? (
                <View style={styles.section} testID={`template-days-${template.id}`}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Which day?
                  </ThemedText>
                  <View style={styles.row}>
                    {template.days.map((d) => (
                      <ActionButton
                        key={d.id}
                        testID={`template-day-${template.id}-${d.id}`}
                        label={d.name}
                        detail={`${d.exercises.length} exercises`}
                        onPress={() => {
                          startFromTemplate(template.id, d.id);
                          setPickedTemplate(null);
                          openWorkout();
                        }}
                      />
                    ))}
                  </View>
                  <View style={styles.row}>
                    {template.days.map((d) => (
                      <ActionButton
                        key={d.id}
                        testID={`template-copy-${template.id}-${d.id}`}
                        label={`Copy ${d.name}`}
                        detail="into my templates"
                        onPress={() =>
                          router.push({
                            pathname: '/template-editor',
                            params: { fromTemplate: template.id, fromDay: d.id },
                          })
                        }
                      />
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
            <View style={styles.section} testID="my-templates">
              <ThemedText type="smallBold">My templates</ThemedText>
              {userTemplates.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary" testID="my-templates-empty">
                  None yet. Build your own, or copy a day from above.
                </ThemedText>
              ) : (
                userTemplates.map((t, i) => {
                  const n = t.days[0]?.exercises.length ?? 0;
                  return (
                    <View key={t.id} style={styles.row}>
                      <ActionButton
                        testID={`my-template-${i}`}
                        label={t.name}
                        detail={`${n} exercise${n === 1 ? '' : 's'}`}
                        style={styles.grow}
                        onPress={() => {
                          startFromTemplate(t.id, t.days[0]?.id ?? USER_TEMPLATE_DAY_ID);
                          openWorkout();
                        }}
                      />
                      <ActionButton
                        testID={`my-template-edit-${i}`}
                        label="Edit"
                        accessibilityLabel={`Edit ${t.name}`}
                        onPress={() => router.push({ pathname: '/template-editor', params: { id: t.id } })}
                      />
                    </View>
                  );
                })
              )}
              <ActionButton
                label="New template"
                testID="new-template"
                onPress={() => router.push('/template-editor')}
              />
            </View>
            <View style={styles.row}>
              <ActionButton
                label="Repeat last workout"
                testID="repeat-last"
                disabled={recent.length === 0}
                onPress={onRepeatLast}
              />
              <ActionButton
                label="Start empty"
                testID="start-empty"
                onPress={() => {
                  startEmpty();
                  openWorkout();
                }}
              />
            </View>
          </>
        )}

        <View style={styles.section}>
          <ThemedText type="smallBold">Recent workouts</ThemedText>
          <ActionButton
            label="History"
            detail="Calendar, graphs, PRs"
            testID="open-history"
            onPress={() => router.push('/history')}
          />
          {recent.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" testID="recent-empty">
              Nothing logged yet. Day one starts whenever you say so.
            </ThemedText>
          ) : (
            recent.map((w, i) => (
              <View key={w.id} testID={`recent-workout-${i}`} style={styles.recent}>
                <ThemedText type="smallBold">{w.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {`${w.date} · ${w.exerciseCount} exercises · ${w.setCount} sets · ${formatWeightLabel(w.volumeKg, units)}`}
                </ThemedText>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  section: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  grow: {
    flexGrow: 1,
  },
  recent: {
    gap: Spacing.half,
  },
});
