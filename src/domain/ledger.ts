// Points ledger. Pure. Rule spec: __tests__/scenario.frozen.ts (R4-R7, R10-R13, R15).
// Persisted state is events; lines and balance are derived here, one local day at a time.
//
// Replay per local date (chunk 6):
//   1. r = dayLedger({ date, dayEvents, openingBalance, streak, bests, mission }, tuning)
//      (quest, bonus, workout, PR, side-mission and freeze_bought lines, in event order;
//      freeze buys check the balance here, then addFreeze checks maxHeld)
//   2. outcome = dayOutcome(completedQuests(dayEvents).length, r.streak.freezes, isOpen, tuning)
//      step = stepStreak(r.streak, outcome, tuning)
//   3. m = milestoneLine(date, step); ledger = m ? earn(r.ledger, m) : r.ledger
//   DayResult.ledger = ledger.lines, DayResult.balance = ledger.balance; carry r.bests,
//   r.missionFacts (append to the week's earlierDays) and step.state forward.

import type { Tuning } from '../config/tuning';
import { weekStartOf } from './days';
import { capPRAwards, detectPRs, type ExerciseBests } from './prs';
import { completedQuests, savedQuestSet } from './quests';
import { sideMissionLine, type MissionDayFacts } from './sideMission';
import { addFreeze, type StreakState } from './streak';
import type { DomainEvent, LedgerLine, LedgerSource, LocalDate, SideMissionAssignedEvent } from './types';

/** Sources that take points away. M5 adds oath purchases here. */
export type SpendSource = Extract<LedgerSource, 'freeze_bought'>;

/** Lines plus their running sum. `balance` is never negative. */
export interface LedgerState {
  readonly lines: readonly LedgerLine[];
  readonly balance: number;
}

export function emptyLedger(openingBalance = 0): LedgerState {
  if (!Number.isFinite(openingBalance) || openingBalance < 0) {
    throw new Error(`Opening balance must be >= 0, got ${openingBalance}`);
  }
  return { lines: [], balance: openingBalance };
}

/** Sum of points over lines. */
export function balanceOf(lines: readonly LedgerLine[]): number {
  return lines.reduce((acc, l) => acc + l.points, 0);
}

const assertPrice = (price: number): void => {
  if (!Number.isInteger(price) || price <= 0) throw new Error(`Price must be a positive integer, got ${price}`);
};

/**
 * Try a spend. Returns the new balance, or null when balance < price (the spend fails and
 * changes nothing: no ledger line, no item). A non-positive or non-integer price throws.
 */
export function trySpend(balance: number, price: number): number | null {
  assertPrice(price);
  return balance >= price ? balance - price : null;
}

/** Append an earn line (points > 0). */
export function earn(ledger: LedgerState, line: LedgerLine): LedgerState {
  if (!(line.points > 0)) throw new Error(`An earn line needs points > 0, got ${line.points}`);
  return { lines: [...ledger.lines, line], balance: ledger.balance + line.points };
}

/**
 * Spend `price` (passed in: tuning.freezes.price, or an oath price in M5). Returns the ledger
 * with one line of -price, or null when the balance cannot pay (nothing changes).
 */
export function spend(
  ledger: LedgerState,
  date: LocalDate,
  source: SpendSource,
  price: number,
  ref?: string,
): LedgerState | null {
  const balance = trySpend(ledger.balance, price);
  if (balance === null) return null;
  const line: LedgerLine = ref === undefined ? { date, source, points: -price } : { date, source, points: -price, ref };
  return { lines: [...ledger.lines, line], balance };
}

/**
 * Buy one streak freeze: fails (null, nothing changes) when already at maxHeld or the balance
 * is below tuning.freezes.price.
 */
export function buyFreeze(
  ledger: LedgerState,
  streak: StreakState,
  date: LocalDate,
  tuning: Tuning,
): { ledger: LedgerState; streak: StreakState } | null {
  const nextStreak = addFreeze(streak, tuning);
  if (!nextStreak) return null;
  const nextLedger = spend(ledger, date, 'freeze_bought', tuning.freezes.price);
  if (!nextLedger) return null;
  return { ledger: nextLedger, streak: nextStreak };
}

/** The streak-milestone line for a stepStreak result, or undefined when none was reached. */
export function milestoneLine(
  date: LocalDate,
  step: { readonly milestonePoints: number; readonly milestoneDays?: number },
): LedgerLine | undefined {
  if (step.milestoneDays === undefined || step.milestonePoints <= 0) return undefined;
  return { date, source: 'streak_milestone', points: step.milestonePoints, ref: String(step.milestoneDays) };
}

export interface DayLedgerInput {
  readonly date: LocalDate;
  /** All events of `date`, in array order. */
  readonly dayEvents: readonly DomainEvent[];
  /** Balance at the end of the previous day (>= 0). */
  readonly openingBalance: number;
  /** Streak state at the start of the day (freezes held before the day's buys). */
  readonly streak: StreakState;
  /** Best e1RM per exercise from all earlier days. */
  readonly bests: ExerciseBests;
  /** The week's saved mission and the facts of that week's earlier days, if any. */
  readonly mission?: {
    readonly assigned: SideMissionAssignedEvent;
    readonly earlierDays: readonly MissionDayFacts[];
  };
}

export interface DayLedgerResult {
  /** The day's lines (no streak milestone yet: see milestoneLine) and the running balance. */
  readonly ledger: LedgerState;
  /** Streak state after the day's freeze buys (before the day's outcome is applied). */
  readonly streak: StreakState;
  readonly bests: ExerciseBests;
  /** The day's side-mission facts, for later days of the same week. */
  readonly missionFacts: MissionDayFacts;
}

/**
 * One local day's earns and spends, applied in event order:
 * - quest: one line per completed quest (completedQuests rules), at the event that completes it;
 * - all_quests_bonus: once, right after the line that completes a non-empty saved set;
 * - workout: the first workout_finished of the day (its log_workout quest line follows);
 * - pr: per session, detected PRs while the day's award count is under prAwardsPerDay;
 * - side_mission: at the event that first brings the week's progress to target;
 * - freeze_bought: buyFreeze against the balance so far (earlier days + earlier lines today).
 */
export function dayLedger(input: DayLedgerInput, tuning: Tuning): DayLedgerResult {
  const { date, dayEvents } = input;
  let ledger = emptyLedger(input.openingBalance);
  let streak = input.streak;
  let bests = input.bests;

  const mission = input.mission && input.mission.assigned.weekStart === weekStartOf(date) ? input.mission : undefined;
  let missionPaid = false;
  let workedOut = false;
  let proteinReached = false;
  let prCount = 0;
  let prAwarded = 0;
  let paidQuests = 0;
  let bonusPaid = false;

  const facts = (): MissionDayFacts => ({ date, workedOut, proteinReached, prCount });
  /** Earn, skipping a zero award (a tuning value set to 0 pays nothing, adds no line). */
  const add = (line: LedgerLine): void => {
    if (line.points > 0) ledger = earn(ledger, line);
  };

  for (let i = 0; i < dayEvents.length; i++) {
    const e = dayEvents[i];

    if (e.type === 'workout_finished') {
      if (!workedOut) add({ date, source: 'workout', points: tuning.points.workout });
      workedOut = true;
    } else if (e.type === 'protein_target_reached') {
      proteinReached = true;
    } else if (e.type === 'freeze_bought') {
      const bought = buyFreeze(ledger, streak, date, tuning);
      if (bought) ({ ledger, streak } = bought);
    }

    // Quests: whatever this event newly completed (prefix diff keeps completedQuests the one rule).
    const done = completedQuests(dayEvents.slice(0, i + 1));
    for (const id of done.slice(paidQuests)) {
      add({ date, source: 'quest', points: tuning.points.quest, ref: id });
    }
    paidQuests = done.length;
    const saved = savedQuestSet(dayEvents.slice(0, i + 1));
    if (!bonusPaid && saved && saved.length > 0 && done.length === new Set(saved).size) {
      add({ date, source: 'all_quests_bonus', points: tuning.points.allQuestsBonus });
      bonusPaid = true;
    }

    if (e.type === 'workout_finished') {
      const r = detectPRs(bests, e.sets);
      bests = r.bests;
      prCount += r.prs.length;
      const allowed = capPRAwards(r.prs, { ...tuning, prAwardsPerDay: tuning.prAwardsPerDay - prAwarded });
      for (const id of allowed) add({ date, source: 'pr', points: tuning.points.pr, ref: id });
      prAwarded += allowed.length;
    }

    if (mission && !missionPaid) {
      const line = sideMissionLine(mission.assigned, [...mission.earlierDays, facts()], tuning);
      if (line && line.date === date) {
        add(line);
        missionPaid = true;
      }
    }
  }

  return { ledger, streak, bests, missionFacts: facts() };
}
