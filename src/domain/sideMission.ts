// Weekly side mission progress. Pure. Weeks run Monday 00:00 local to Sunday.

import type { SideMissionDef } from '../config/tuning';
import type { LocalDate } from './types';

/** Per-day facts the mission kinds count. */
export interface MissionDayFacts {
  readonly date: LocalDate;
  readonly workedOut: boolean;
  readonly proteinReached: boolean;
  /** PRs detected that day, including any past the daily award cap. */
  readonly prCount: number;
}

/** Progress toward the target from the days of that week seen so far (never above target). */
export function missionProgress(mission: SideMissionDef, weekDays: readonly MissionDayFacts[]): number {
  throw new Error('not implemented');
}

/** Date the mission's target is first reached within its week, or undefined. */
export function missionCompletedOn(mission: SideMissionDef, weekDays: readonly MissionDayFacts[]): LocalDate | undefined {
  throw new Error('not implemented');
}
