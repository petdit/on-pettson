// The Today screen's state (M4): balance, streak, next milestone, freezes, today's quests, the
// all-done bonus, the week's side mission and the companion. Pure: derived from the event log,
// the initial state and the local date of "today" (the caller reads the clock).
// Everything comes from replay(..., today) so it agrees with Profile's Points history.

import type { SideMissionKind, Tuning } from '../config/tuning';
import { QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT, QUESTS } from '../data/quests';
import { localDateKey } from './dates';
import { dateRange, weekStartOf } from './days';
import { detectPRs, type ExerciseBests } from './prs';
import { completedQuests, savedQuestSet } from './quests';
import { replay } from './replay';
import { assignedMission, findSideMission, missionDayFacts, missionProgress } from './sideMission';
import { dayOutcome, initialStreakState } from './streak';
import type {
  DayOutcome,
  DomainEvent,
  InitialState,
  LocalDate,
  QuestCompletedEvent,
  ReplayResult,
  WorkoutFinishedEvent,
} from './types';

/** Quests the app completes itself (PLAN "Quest completion"); never completed by a tap. */
const AUTO_QUESTS: ReadonlySet<string> = new Set([QUEST_LOG_WORKOUT, QUEST_HIT_PROTEIN, QUEST_DOWNLOADED_APP]);

/** Whether a quest is an honor-system tap (false for log_workout, hit_protein, downloaded_app). */
export function isTappableQuest(questId: string): boolean {
  return !AUTO_QUESTS.has(questId);
}

/** Events of one local date, in log order (side missions, dated by week, left out). */
const eventsOn = (events: readonly DomainEvent[], date: LocalDate): DomainEvent[] =>
  events.filter((e) => e.type !== 'side_mission_assigned' && e.date === date);

/**
 * Events to append for a tap on `questId` at `now`: one quest_completed (via 'tap') dated the
 * local day of `now`, or none when the quest is auto-completed, not in that day's saved set,
 * already done, or no set is saved for that day.
 */
export function questTapEvents(events: readonly DomainEvent[], questId: string, now: Date): QuestCompletedEvent[] {
  if (!isTappableQuest(questId)) return [];
  const date = localDateKey(now);
  const day = eventsOn(events, date);
  const set = savedQuestSet(day);
  if (!set?.includes(questId) || completedQuests(day).includes(questId)) return [];
  return [{ type: 'quest_completed', date, questId, via: 'tap' }];
}

/**
 * The streak outcome replay applied to each of `result.days` (same order). Derived from the
 * result: freezes held at the outcome = the previous day's freezes + that day's successful
 * freeze_bought lines. `result` must be replay(events, initialState, tuning[, through]).
 */
export function dayOutcomes(
  result: ReplayResult,
  events: readonly DomainEvent[],
  initialState: InitialState,
  tuning: Tuning,
): DayOutcome[] {
  let prevFreezes = initialStreakState(tuning).freezes;
  const last = result.days.length - 1;
  return result.days.map((day, i) => {
    const held = prevFreezes + day.ledger.filter((l) => l.source === 'freeze_bought').length;
    prevFreezes = day.freezes;
    const done = day.date >= initialState.startDate ? completedQuests(eventsOn(events, day.date)).length : 0;
    return dayOutcome(done, held, i === last, tuning);
  });
}

export interface TodayQuest {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
  /** Completed by the app (log_workout, hit_protein, downloaded_app): not tappable. */
  readonly auto: boolean;
}

export interface NextMilestone {
  /** Streak length that pays. */
  readonly days: number;
  readonly points: number;
  /** Counted days still needed (today included if it is not counted yet). */
  readonly daysLeft: number;
}

export interface SideMissionProgress {
  readonly id: string;
  readonly kind: SideMissionKind;
  /** Monday of the mission's week. */
  readonly weekStart: LocalDate;
  readonly target: number;
  /** 0..target, from the week's days up to today. */
  readonly progress: number;
  readonly done: boolean;
  /** Payout when done (paid as a side_mission ledger line). */
  readonly points: number;
}

/**
 * none: yesterday was not a missed or covered day (or there is no yesterday);
 * shrinking: yesterday was missed with no freeze (swole XP decayed);
 * frozen: yesterday was covered by a freeze (no decay).
 */
export type CompanionDecay = 'none' | 'shrinking' | 'frozen';

export interface CompanionState {
  /** Swole level 0..maxLevel (replay's level for today). */
  readonly level: number;
  readonly maxLevel: number;
  readonly decay: CompanionDecay;
  /** Missed (uncovered) days in a row, ending yesterday. */
  readonly missedInRow: number;
}

export interface TodayState {
  readonly date: LocalDate;
  /** Sum of every ledger line (what Profile's Points history lists). */
  readonly balance: number;
  /** Counted days in the current run (today included once it counts). */
  readonly streak: number;
  /** Null once past the last milestone. */
  readonly nextMilestone: NextMilestone | null;
  readonly freezes: number;
  readonly maxFreezes: number;
  /** Today's saved quest set, in saved order; empty until the day open saves it. */
  readonly quests: readonly TodayQuest[];
  readonly questsDone: number;
  /** Every quest of a non-empty saved set is done. */
  readonly allDone: boolean;
  /** The all-quests bonus and whether today's ledger has its line. */
  readonly allDoneBonus: { readonly points: number; readonly paid: boolean };
  /** The week's saved side mission, or null when none is saved (or its id left tuning). */
  readonly sideMission: SideMissionProgress | null;
  readonly companion: CompanionState;
}

function nextMilestone(streak: number, tuning: Tuning): NextMilestone | null {
  const next = [...tuning.streakMilestones].sort((a, b) => a.days - b.days).find((m) => m.days > streak);
  return next ? { days: next.days, points: next.points, daysLeft: next.days - streak } : null;
}

function sideMissionToday(
  events: readonly DomainEvent[],
  initialState: InitialState,
  today: LocalDate,
  tuning: Tuning,
): SideMissionProgress | null {
  const weekStart = weekStartOf(today);
  const assigned = assignedMission(events, weekStart);
  const def = assigned && findSideMission(assigned.missionId, tuning);
  if (!def) return null;

  // PRs per date, detected in replay's order (by date, then log order; before startDate ignored).
  const prsOn = new Map<LocalDate, number>();
  let bests: ExerciseBests = {};
  const workouts = events
    .map((e, i) => ({ e, i }))
    .filter(
      (x): x is { e: WorkoutFinishedEvent; i: number } =>
        x.e.type === 'workout_finished' && x.e.date >= initialState.startDate && x.e.date <= today,
    )
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? -1 : 1));
  for (const { e } of workouts) {
    const r = detectPRs(bests, e.sets);
    bests = r.bests;
    prsOn.set(e.date, (prsOn.get(e.date) ?? 0) + r.prs.length);
  }

  const from = weekStart > initialState.startDate ? weekStart : initialState.startDate;
  const facts = dateRange(from, today).map((date) => missionDayFacts(date, eventsOn(events, date), prsOn.get(date) ?? 0));
  const progress = missionProgress(def, weekStart, facts);
  return {
    id: def.id,
    kind: def.kind,
    weekStart,
    target: def.target,
    progress,
    done: progress >= def.target,
    points: tuning.points.sideMission,
  };
}

/**
 * The Today screen's state on local date `today`. `initialState` null (nothing loaded or
 * installed yet): balance 0, streak 0, starting freezes, no quests.
 */
export function todayState(
  events: readonly DomainEvent[],
  initialState: InitialState | null,
  today: LocalDate,
  tuning: Tuning,
): TodayState {
  const result = initialState ? replay(events, initialState, tuning, today) : { days: [] };
  const idx = result.days.findIndex((d) => d.date === today);
  const day = idx >= 0 ? result.days[idx] : undefined;
  const last = result.days[result.days.length - 1];

  const dayEvents = initialState && today >= initialState.startDate ? eventsOn(events, today) : [];
  const set = savedQuestSet(dayEvents) ?? [];
  const done = completedQuests(dayEvents);
  const quests: TodayQuest[] = set.map((id) => ({
    id,
    title: QUESTS.find((q) => q.id === id)?.title ?? id,
    done: done.includes(id),
    auto: !isTappableQuest(id),
  }));

  let decay: CompanionDecay = 'none';
  let missedInRow = 0;
  if (initialState && idx > 0) {
    const outcomes = dayOutcomes(result, events, initialState, tuning);
    if (outcomes[idx - 1] === 'covered') decay = 'frozen';
    for (let i = idx - 1; i >= 0 && outcomes[i] === 'missed'; i--) missedInRow++;
    if (missedInRow > 0) decay = 'shrinking';
  }

  const streak = day?.streak ?? 0;
  return {
    date: today,
    balance: last?.balance ?? 0,
    streak,
    nextMilestone: nextMilestone(streak, tuning),
    freezes: day?.freezes ?? initialStreakState(tuning).freezes,
    maxFreezes: tuning.freezes.maxHeld,
    quests,
    questsDone: done.length,
    allDone: set.length > 0 && quests.every((q) => q.done),
    allDoneBonus: {
      points: tuning.points.allQuestsBonus,
      paid: day?.ledger.some((l) => l.source === 'all_quests_bonus') ?? false,
    },
    sideMission: initialState ? sideMissionToday(events, initialState, today, tuning) : null,
    companion: { level: day?.swoleLevel ?? 0, maxLevel: tuning.swole.thresholds.length, decay, missedInRow },
  };
}
