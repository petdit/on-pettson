import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ExercisePicker } from '@/components/exercise-picker';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedText } from '@/components/themed-text';
import { TEMPLATE_MAX_EXERCISES, TEMPLATE_MAX_SETS, TEMPLATE_NAME_MAX_LENGTH } from '@/config/tuning';
import { Spacing } from '@/constants/theme';
import { exerciseById } from '@/data/exercises';
import {
  addDraftExercise,
  draftFromBuiltInDay,
  draftFromUserTemplate,
  emptyDraft,
  moveDraftExercise,
  removeDraftExercise,
  renameDraft,
  setDraftSets,
  validateDraft,
  type TemplateDraft,
} from '@/domain/userTemplates';
import { useTheme } from '@/hooks/use-theme';
import { useTemplateStore } from '@/state/app-templates';
import type { TemplateSaveError } from '@/state/template-store';

const ERROR_COPY: Record<TemplateSaveError, string> = {
  name_empty: "Give it a name. Even 'Chest day 7' counts.",
  name_too_long: `Name's too long: ${TEMPLATE_NAME_MAX_LENGTH} characters, tops.`,
  no_exercises: 'Add at least one exercise. A template of nothing is just a nap.',
  too_many_exercises: `More than ${TEMPLATE_MAX_EXERCISES} exercises. Save some for tomorrow.`,
  bad_sets: `Sets go from 1 to ${TEMPLATE_MAX_SETS}.`,
  unknown_exercise: "One of those exercises isn't in the library. Swap it out.",
  unknown_template: "That template's gone. Make a new one.",
  save_failed: "Couldn't save that. Your template is still here: try again.",
};

const setsLabel = (n: number) => `${n} set${n === 1 ? '' : 's'}`;

type Params = { id?: string; fromTemplate?: string; fromDay?: string };

/**
 * Create or edit a user template: name, exercises from the library, sets per exercise, order.
 * `?id=` edits a user template; `?fromTemplate=&fromDay=` starts a new one from a built-in day
 * (built-ins are read-only). Saving returns to Log home.
 */
export default function TemplateEditorScreen() {
  const { id, fromTemplate, fromDay } = useLocalSearchParams<Params>();
  const hydrated = useTemplateStore((s) => s.hydrated);
  const existing = useTemplateStore((s) => (id ? s.templates.find((t) => t.id === id) : undefined));
  const title = id ? 'Edit template' : 'New template';

  if (id && !hydrated) {
    return <PlaceholderScreen name="template-editor" title={title} line="Loading..." />;
  }
  if (id && !existing) {
    return (
      <PlaceholderScreen name="template-editor" title={title} line="">
        <ThemedText type="small" testID="template-not-found">
          {ERROR_COPY.unknown_template}
        </ThemedText>
      </PlaceholderScreen>
    );
  }
  const initial: TemplateDraft = existing
    ? draftFromUserTemplate(existing)
    : ((fromTemplate && fromDay ? draftFromBuiltInDay(fromTemplate, fromDay) : null) ?? emptyDraft());
  return <TemplateEditor key={id ?? 'new'} title={title} id={id} initial={initial} />;
}

function TemplateEditor({ title, id, initial }: { title: string; id?: string; initial: TemplateDraft }) {
  const router = useRouter();
  const theme = useTheme();
  const save = useTemplateStore((s) => s.save);
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [saveErrors, setSaveErrors] = useState<readonly TemplateSaveError[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);

  const errors: readonly TemplateSaveError[] = tried ? [...validateDraft(draft), ...saveErrors] : [];
  const last = draft.exercises.length - 1;

  const onSave = async () => {
    setTried(true);
    setSaveErrors([]);
    if (validateDraft(draft).length > 0) return;
    setSaving(true);
    try {
      const r = await save(draft, id);
      if (r.ok) router.dismissTo('/log');
      else setSaveErrors(r.errors.filter((e) => e === 'unknown_template' || e === 'save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PlaceholderScreen
      name="template-editor"
      title={title}
      line="Name it, stack the lifts, pick the sets. Weights come later, at the bar.">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          testID="template-name"
          accessibilityLabel="Template name"
          placeholder="Template name"
          placeholderTextColor={theme.textSecondary}
          value={draft.name}
          onChangeText={(name) => setDraft((d) => renameDraft(d, name))}
          style={[styles.input, { color: theme.text, borderColor: theme.textSecondary }]}
        />

        {draft.exercises.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" testID="template-exercises-empty">
            No exercises yet.
          </ThemedText>
        ) : null}
        {draft.exercises.map((ex, i) => {
          const name = exerciseById(ex.exerciseId)?.name ?? ex.exerciseId;
          return (
            <View
              // Rows have no ids (one lift may appear twice); position + lift is stable enough here.
              key={`${i}-${ex.exerciseId}`}
              testID={`template-ex-${i}`}
              style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold" testID={`template-ex-${i}-name`}>
                {name}
              </ThemedText>
              <View style={styles.row}>
                <ActionButton
                  label="-"
                  accessibilityLabel={`Fewer sets of ${name}`}
                  testID={`template-ex-${i}-sets-dec`}
                  disabled={ex.sets <= 1}
                  onPress={() => setDraft((d) => setDraftSets(d, i, ex.sets - 1))}
                />
                <ThemedText type="small" style={styles.sets} testID={`template-ex-${i}-sets`}>
                  {setsLabel(ex.sets)}
                </ThemedText>
                <ActionButton
                  label="+"
                  accessibilityLabel={`More sets of ${name}`}
                  testID={`template-ex-${i}-sets-inc`}
                  disabled={ex.sets >= TEMPLATE_MAX_SETS}
                  onPress={() => setDraft((d) => setDraftSets(d, i, ex.sets + 1))}
                />
              </View>
              <View style={styles.row}>
                <ActionButton
                  label="Up"
                  accessibilityLabel={`Move ${name} up`}
                  testID={`template-ex-${i}-up`}
                  disabled={i === 0}
                  onPress={() => setDraft((d) => moveDraftExercise(d, i, -1))}
                />
                <ActionButton
                  label="Down"
                  accessibilityLabel={`Move ${name} down`}
                  testID={`template-ex-${i}-down`}
                  disabled={i === last}
                  onPress={() => setDraft((d) => moveDraftExercise(d, i, 1))}
                />
                <ActionButton
                  label="Remove"
                  accessibilityLabel={`Remove ${name}`}
                  testID={`template-ex-${i}-remove`}
                  onPress={() => setDraft((d) => removeDraftExercise(d, i))}
                />
              </View>
            </View>
          );
        })}

        {picking ? (
          <ExercisePicker
            onPick={(exerciseId) => {
              setDraft((d) => addDraftExercise(d, exerciseId));
              setPicking(false);
            }}
            onClose={() => setPicking(false)}
          />
        ) : (
          <ActionButton
            label="Add exercise"
            testID="template-add-exercise"
            disabled={draft.exercises.length >= TEMPLATE_MAX_EXERCISES}
            onPress={() => setPicking(true)}
          />
        )}

        {errors.length > 0 ? (
          <View style={styles.errors} testID="template-errors" accessibilityLiveRegion="polite">
            {errors.map((e) => (
              <ThemedText key={e} type="small" testID={`template-error-${e}`}>
                {ERROR_COPY[e]}
              </ThemedText>
            ))}
          </View>
        ) : null}

        <View style={styles.row}>
          <ActionButton label="Save template" testID="template-save" variant="primary" disabled={saving} onPress={onSave} />
          <ActionButton label="Cancel" testID="template-cancel" onPress={() => router.dismissTo('/log')} />
        </View>
      </ScrollView>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 16,
  },
  card: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sets: {
    minWidth: 56,
    textAlign: 'center',
  },
  errors: {
    gap: Spacing.half,
  },
});
