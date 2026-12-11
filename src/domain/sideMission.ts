// Weekly side mission: seeded draw and progress. Pure. Weeks run Monday 00:00 local to Sunday
// (scenario rule R13). Replay: for the week of each date, assignedMission(events, weekStart);
// build one MissionDayFacts per replayed day of that week (missionDayFacts, prCount from
// dayPRs().detected.length); sideMissionLine(...) gives the week's single payout line, which
// lands on the day whose date equals line.date.

import type { SideMissionDef, Tuning } from '../config/tuning';
import { addDays, weekStartOf } from './days';
import { hashString, mulberry32 } from './quests';
import type { DomainEvent, LedgerLine, LocalDate, SideMissionAssignedEvent } from './types';

/** Per-day facts the mission kinds count. One entry per date. */
export interface MissionDayFacts {
  readonly date: LocalDate;
  readonly workedOut: boolean;
  readonly proteinReached: boolean;
  /** PRs detected that day, including any past the daily award cap. */
  readonly prCount: number;
}

/**
 * Draw the week's mission from tuning.sideMissions, seeded by installId + week start (the
 * Monday on or before `date`), so every day of that week draws the same one. Returns the event
 * to save; the saved event, not a redraw, is what counts afterwards. Throws on an empty list.
 */
export function drawSideMission(installId: string, date: LocalDate, tuning: Tuning): SideMissionAssignedEvent {
  const list = tuning.sideMissions;
  if (list.length === 0) throw new Error('tuning.sideMissions is empty');
  const weekStart = weekStartOf(date);
  const rand = mulberry32(hashString(`${installId}|week|${weekStart}`));
  const mission = list[Math.floor(rand() * list.length)];
  return { type: 'side_mission_assigned', weekStart, missionId: mission.id };
}

export function findSideMission(missionId: string, tuning: Tuning): SideMissionDef | undefined {
  return tuning.sideMissions.find((m) => m.id === missionId);
}

/** The week's saved mission: the first side_mission_assigned with that weekStart, if any. */
export function assignedMission(events: readonly DomainEvent[], weekStart: LocalDate): SideMissionAssignedEvent | undefined {
  for (const e of events) if (e.type === 'side_mission_assigned' && e.weekStart === weekStart) return e;
  return undefined;
}

/** One day's facts from its events (events dated another day are ignored). */
export function missionDayFacts(date: LocalDate, dayEvents: readonly DomainEvent[], prCount: number): MissionDayFacts {
  const today = dayEvents.filter((e) => e.type !== 'side_mission_assigned' && e.date === date);
  return {
    date,
    workedOut: today.some((e) => e.type === 'workout_finished'),
    proteinReached: today.some((e) => e.type === 'protein_target_reached'),
    prCount,
  };
}

const dayValue = (mission: SideMissionDef, d: MissionDayFacts): number => {
  switch (mission.kind) {
    case 'workout_days':
      return d.workedOut ? 1 : 0;
    case 'protein_days':
      return d.proteinReached ? 1 : 0;
    case 'prs':
      return d.prCount;
  }
};

/** The days inside weekStart..weekStart+6, by date. Monday 00:00 local starts a fresh count. */
const daysOfWeek = (weekStart: LocalDate, days: readonly MissionDayFacts[]): MissionDayFacts[] => {
  const sunday = addDays(weekStart, 6);
  return days.filter((d) => d.date >= weekStart && d.date <= sunday).sort((a, b) => (a.date < b.date ? -1 : 1));
};

/** Progress toward the target from that week's days seen so far (never above target). */
export function missionProgress(mission: SideMissionDef, weekStart: LocalDate, days: readonly MissionDayFacts[]): number {
  const sum = daysOfWeek(weekStart, days).reduce((acc, d) => acc + dayValue(mission, d), 0);
  return Math.min(mission.target, sum);
}

/** Date the mission's target is first reached within its week, or undefined. */
export function missionCompletedOn(
  mission: SideMissionDef,
  weekStart: LocalDate,
  days: readonly MissionDayFacts[],
): LocalDate | undefined {
  let sum = 0;
  for (const d of daysOfWeek(weekStart, days)) {
    sum += dayValue(mission, d);
    if (sum >= mission.target) return d.date;
  }
  return undefined;
}

/**
 * The week's single payout: one 'side_mission' line dated the completion day, or undefined
 * (not completed, or the saved id is no longer in tuning).
 */
export function sideMissionLine(
  assigned: SideMissionAssignedEvent,
  days: readonly MissionDayFacts[],
  tuning: Tuning,
): LedgerLine | undefined {
  const mission = findSideMission(assigned.missionId, tuning);
  if (!mission) return undefined;
  const date = missionCompletedOn(mission, assigned.weekStart, days);
  if (date === undefined) return undefined;
  return { date, source: 'side_mission', points: tuning.points.sideMission, ref: mission.id };
}
