// Companion swole level from recent consistency. Pure. Rule spec: scenario.frozen.ts.

import type { Tuning } from '../config/tuning';
import type { DayOutcome } from './types';

/** Swole XP after one day: counted +xpPerCountedDay (cap xpCap); missed -decayPerMissedDay (floor 0); covered/open unchanged. */
export function stepSwoleXp(xp: number, outcome: DayOutcome, tuning: Tuning): number {
  throw new Error('not implemented');
}

/** Level 0..4 = number of tuning.swole.thresholds with xp >= threshold. */
export function swoleLevel(xp: number, tuning: Tuning): number {
  throw new Error('not implemented');
}
