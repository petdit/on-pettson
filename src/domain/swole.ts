// Companion swole level from recent consistency. Pure. Rule spec: scenario.frozen.ts (R14).
// Swole XP starts at 0; replay steps it once per day with that day's streak outcome.

import type { Tuning } from '../config/tuning';
import type { DayOutcome } from './types';

/** Swole XP after one day: counted +xpPerCountedDay (cap xpCap); missed -decayPerMissedDay (floor 0); covered/open unchanged. */
export function stepSwoleXp(xp: number, outcome: DayOutcome, tuning: Tuning): number {
  const { xpPerCountedDay, decayPerMissedDay, xpCap } = tuning.swole;
  switch (outcome) {
    case 'counted':
      return Math.min(xpCap, xp + xpPerCountedDay);
    case 'missed':
      return Math.max(0, xp - decayPerMissedDay);
    case 'covered':
    case 'open':
      return xp;
  }
}

/** Level 0..4 = number of tuning.swole.thresholds with xp >= threshold. */
export function swoleLevel(xp: number, tuning: Tuning): number {
  return tuning.swole.thresholds.filter((t) => xp >= t).length;
}
