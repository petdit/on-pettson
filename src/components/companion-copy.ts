// Copy that names the companion. Every line goes through companionCallName, so it follows the
// user's pick and name and never hardcodes "bro" (CLAUDE.md, snapshot "Sub-page: Bro").

import { DEFAULT_COMPANION_PICK } from '@/config/tuning';
import { companionCallName, type CompanionIdentity } from '@/domain/companion';
import type { CompanionState } from '@/domain/today';

/** Before the saved pick is read (and in presentational tests): neutral, no name. */
export const DEFAULT_COMPANION_IDENTITY: CompanionIdentity = { pick: DEFAULT_COMPANION_PICK, name: '' };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** First letter upper-cased, for a call name opening a sentence ("your sis" -> "Your sis"). */
export function sentenceStart(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The companion's title on its page: the name, else "Your <noun>". */
export function companionTitle(identity: CompanionIdentity): string {
  return sentenceStart(companionCallName(identity));
}

/** Decay line under the swole level (Today panel and the companion page). */
export function companionStatusLine(c: CompanionState, identity: CompanionIdentity): string {
  const who = companionCallName(identity);
  if (c.decay === 'shrinking') {
    return `Missed ${plural(c.missedInRow, 'day')}, ${who} shrank a little. Day 1 again. We go again.`;
  }
  if (c.decay === 'frozen') return `A freeze covered yesterday. ${sentenceStart(who)} kept the gains.`;
  return `${sentenceStart(who)} grows with every day you show up.`;
}

/** "<Name> is flexing on your behalf." (all-quests celebration, PR moment). */
export function companionFlexLine(identity: CompanionIdentity): string {
  return `${sentenceStart(companionCallName(identity))} is flexing on your behalf.`;
}
