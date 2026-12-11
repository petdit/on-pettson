// Companion identity (M4): the user's pick (Bro, Sis or neutral) and an optional name.
// Pure: no React, no storage. Copy that names the companion goes through companionCallName,
// so shared copy is never bro-locked (snapshot "Sub-page: Bro", decided 2026-11-18).

export type CompanionPick = 'bro' | 'sis' | 'neutral';

export const COMPANION_PICKS: readonly CompanionPick[] = ['bro', 'sis', 'neutral'];

export interface CompanionIdentity {
  readonly pick: CompanionPick;
  /** Trimmed name; '' = no name yet. */
  readonly name: string;
}

export function isCompanionPick(x: unknown): x is CompanionPick {
  return x === 'bro' || x === 'sis' || x === 'neutral';
}

const NOUNS: Record<CompanionPick, string> = {
  bro: 'bro',
  sis: 'sis',
  neutral: 'buddy', // copy, not a tunable: the neutral word (design names none)
};

/** What the companion is, as a lowercase noun: "bro", "sis", "buddy". */
export function companionNoun(pick: CompanionPick): string {
  return NOUNS[pick];
}

/**
 * Typed name -> name to save: trimmed, inner whitespace collapsed to one space. Blank -> ''
 * (no name). Longer than `maxLength` after trimming, or not a string -> null (refuse).
 */
export function parseCompanionName(text: string, maxLength: number): string | null {
  if (typeof text !== 'string') return null;
  const name = text.trim().replace(/\s+/g, ' ');
  return name.length > maxLength ? null : name;
}

/** How copy refers to the companion mid-sentence: its name, else "your <noun>". */
export function companionCallName(identity: CompanionIdentity): string {
  return identity.name !== '' ? identity.name : `your ${companionNoun(identity.pick)}`;
}
