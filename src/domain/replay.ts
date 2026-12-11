// The one fixed M1 entry point. Pure: everything derives from events + initial state + tuning.
// Rule spec: __tests__/scenario.test.ts (top comment block).
//
// Per local date, startDate .. latest event date (R1) or `through` if later, including days
// with no events:
//   1. dayLedger: quest, bonus, workout, PR, side-mission and freeze_bought lines in event
//      order (freeze buys land before the outcome, so a freeze bought today covers today);
//   2. dayOutcome + stepStreak (the latest day is open) and stepSwoleXp with the same outcome;
//   3. a streak milestone line, if the step reached one.

import type { Tuning } from '../config/tuning';
import { addDays, dateRange, parseLocalDate, weekStartOf } from './days';
import { dayLedger, earn, milestoneLine } from './ledger';
import type { ExerciseBests } from './prs';
import { completedQuests } from './quests';
import { assignedMission, type MissionDayFacts } from './sideMission';
import { dayOutcome, initialStreakState, stepStreak } from './streak';
import { stepSwoleXp, swoleLevel } from './swole';
import type { DayResult, DomainEvent, InitialState, LocalDate, ReplayResult } from './types';

/** An event's local date; a side mission's is its weekStart (R1). */
const dateOf = (e: DomainEvent): LocalDate => (e.type === 'side_mission_assigned' ? e.weekStart : e.date);

/**
 * `through` (optional, M4): replay at least up to this local date (today), so the event-less
 * days after the latest event are judged (missed / covered) and `through` is the open day.
 * Adds no ledger lines. Ignored when not after the latest event date or before startDate.
 */
export function replay(
  events: readonly DomainEvent[],
  initialState: InitialState,
  tuning: Tuning,
  through?: LocalDate,
): ReplayResult {
  const start = initialState.startDate;
  parseLocalDate(start);

  // Events before startDate are ignored, except the side mission of startDate's own week (a
  // mid-week install: its event is dated that week's Monday, before startDate). That event is
  // grouped under startDate. The rest grouped by date, array order kept.
  const byDate = new Map<LocalDate, DomainEvent[]>();
  const kept: DomainEvent[] = [];
  let end: LocalDate | undefined;
  for (const e of events) {
    let date = dateOf(e);
    parseLocalDate(date);
    if (date < start) {
      if (e.type !== 'side_mission_assigned' || addDays(e.weekStart, 6) < start) continue;
      date = start;
    }
    kept.push(e);
    const list = byDate.get(date);
    if (list) list.push(e);
    else byDate.set(date, [e]);
    if (end === undefined || date > end) end = date;
  }
  if (through !== undefined) {
    parseLocalDate(through);
    if (through >= start && (end === undefined || through > end)) end = through;
  }
  if (end === undefined) return { days: [] };

  let balance = 0;
  let streak = initialStreakState(tuning);
  let bests: ExerciseBests = {};
  let xp = 0;
  let week: LocalDate | undefined;
  let weekFacts: MissionDayFacts[] = [];
  const days: DayResult[] = [];

  for (const date of dateRange(start, end)) {
    const dayEvents = byDate.get(date) ?? [];
    const ws = weekStartOf(date);
    if (ws !== week) {
      week = ws;
      weekFacts = [];
    }
    const assigned = assignedMission(kept, ws);

    const r = dayLedger(
      {
        date,
        dayEvents,
        openingBalance: balance,
        streak,
        bests,
        mission: assigned ? { assigned, earlierDays: weekFacts } : undefined,
      },
      tuning,
    );
    bests = r.bests;
    weekFacts = [...weekFacts, r.missionFacts];

    const outcome = dayOutcome(completedQuests(dayEvents).length, r.streak.freezes, date === end, tuning);
    const step = stepStreak(r.streak, outcome, tuning);
    streak = step.state;
    xp = stepSwoleXp(xp, outcome, tuning);

    const m = milestoneLine(date, step);
    const ledger = m ? earn(r.ledger, m) : r.ledger;
    balance = ledger.balance;

    days.push({
      date,
      balance,
      streak: streak.streak,
      freezes: streak.freezes,
      swoleLevel: swoleLevel(xp, tuning),
      ledger: ledger.lines,
    });
  }
  return { days };
}
