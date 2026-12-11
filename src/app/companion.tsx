import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { Companion, companionLevel } from '@/components/companion';
import { companionStatusLine, companionTitle } from '@/components/companion-copy';
import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedText } from '@/components/themed-text';
import { COMPANION_NAME_MAX_LENGTH } from '@/config/tuning';
import { Spacing } from '@/constants/theme';
import { COMPANION_PICKS, parseCompanionName, type CompanionPick } from '@/domain/companion';
import { useTheme } from '@/hooks/use-theme';
import { useCompanionIdentity, useSettingsStore } from '@/state/app-settings';
import { useTodayState } from '@/state/today-store';

const PICK_LABELS: Record<CompanionPick, string> = { bro: 'Bro', sis: 'Sis', neutral: 'Neutral' };

/** Drawn size per swole level (1..5): bigger as it grows, smaller as gains decay. */
const sizeFor = (level: number) => 140 + level * 20;

/**
 * Companion page (snapshot "Sub-page: Bro"; opened from the Today panel): the companion at its
 * swole level, the decay state, and its name. Pick Bro / Sis / neutral and a name here; both
 * are settings, saved together.
 */
export default function CompanionScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { companion } = useTodayState();
  const identity = useCompanionIdentity();
  const setCompanion = useSettingsStore((s) => s.setCompanion);
  // Unsaved edits; null = show the saved value (which may still be loading).
  const [draftPick, setDraftPick] = useState<CompanionPick | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [message, setMessage] = useState<'saved' | 'too-long' | 'failed' | null>(null);
  const pick = draftPick ?? identity.pick;
  const name = draftName ?? identity.name;
  const level = companionLevel(companion.level);

  const onSave = () => {
    if (parseCompanionName(name, COMPANION_NAME_MAX_LENGTH) === null) {
      setMessage('too-long');
      return;
    }
    setCompanion(pick, name)
      .then(() => {
        setDraftPick(null);
        setDraftName(null);
        setMessage('saved');
      })
      .catch((err: unknown) => {
        console.error('saving the companion failed', err);
        setMessage('failed');
      });
  };

  return (
    <PlaceholderScreen name="companion" title="Companion" line="Shows up when you do. Shrinks a bit when you do not.">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.center, { backgroundColor: theme.backgroundElement }]}>
          <Companion level={level} size={sizeFor(level)} identity={identity} />
          <ThemedText type="subtitle" testID="companion-name">
            {companionTitle(identity)}
          </ThemedText>
          <ThemedText type="smallBold" testID="companion-swole-level">
            Swole level {level} of {companionLevel(companion.maxLevel)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" testID="companion-decay" style={styles.centerText}>
            {companionStatusLine(companion, identity)}
          </ThemedText>
        </View>

        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold">Pick your companion</ThemedText>
          <View style={styles.row} testID="companion-pick">
            {COMPANION_PICKS.map((p) => (
              <ActionButton
                key={p}
                label={PICK_LABELS[p]}
                testID={`companion-pick-${p}`}
                variant={pick === p ? 'primary' : 'plain'}
                accessibilityState={{ selected: pick === p }}
                onPress={() => {
                  setDraftPick(p);
                  setMessage(null);
                }}
              />
            ))}
          </View>
          <ThemedText type="smallBold">Name</ThemedText>
          <TextInput
            testID="companion-name-input"
            accessibilityLabel="Companion name"
            placeholder="No name yet"
            placeholderTextColor={theme.textSecondary}
            maxLength={COMPANION_NAME_MAX_LENGTH}
            value={name}
            onChangeText={(t) => {
              setDraftName(t);
              setMessage(null);
            }}
            style={[styles.input, { color: theme.text, borderColor: theme.textSecondary }]}
          />
          {message === 'too-long' ? (
            <ThemedText type="small" themeColor="textSecondary" testID="companion-name-error">
              {`Names top out at ${COMPANION_NAME_MAX_LENGTH} characters.`}
            </ThemedText>
          ) : null}
          {message === 'failed' ? (
            <ThemedText type="small" themeColor="textSecondary" testID="companion-save-error">
              Could not save that. Try again.
            </ThemedText>
          ) : null}
          {message === 'saved' ? (
            <ThemedText type="small" themeColor="textSecondary" testID="companion-saved">
              Saved.
            </ThemedText>
          ) : null}
          <ActionButton label="Save" testID="companion-save" variant="primary" onPress={onSave} />
        </View>

        <ActionButton label="Back to Today" testID="companion-back" onPress={() => router.dismissTo('/')} />
      </ScrollView>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  card: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  center: {
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 16,
  },
});
