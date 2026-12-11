// Domain types for the M1 rules engine. Pure TypeScript: no React, no storage, no Date.now().
// The rule interpretations are specified in __tests__/scenario.test.ts (top comment block).

import type { Weekday } from '../config/tuning';

/** Local calendar date 'YYYY-MM-DD' (same format as localDateKey in dates.ts). */
export type LocalDate = string;

/** One logged set. Weight in kg (display units are a setting, storage is kg). */
export interface WorkoutSet {
  readonly exerciseId: string;
  readonly weightKg: number;
  readonly reps: number;
}

/** The day's quest set, drawn once (seed = install id + local date) and saved. */
export interface QuestSetSavedEvent {
  readonly type: 'quest_set_saved';
  readonly date: LocalDate;
  readonly questIds: readonly string[];
}

/**
 * A quest marked done. `via: 'tap'` = honor-system tap; `via: 'auto'` = completed by the app,
 * honoured only for "Downloaded the app" (onboarding pre-tick; other ids ignored).
 * log_workout and hit_protein need no quest_completed event: replay completes them from
 * workout_finished / protein_target_reached.
 */
export interface QuestCompletedEvent {
  readonly type: 'quest_completed';
  readonly date: LocalDate;
  readonly questId: string;
  readonly via: 'tap' | 'auto';
}

/**
 * Log finish. Sets drive PR detection. `date` is the local date of the finish. The optional
 * fields are written by the Log (M2) for history and the summary; replay ignores them.
 */
export interface WorkoutFinishedEvent {
  readonly type: 'workout_finished';
  readonly date: LocalDate;
  /** Completed sets only, in logged order. */
  readonly sets: readonly WorkoutSet[];
  /** Unique id of the workout (same as the in-progress workout's id). */
  readonly id?: string;
  readonly name?: string;
  /** ISO instants (Date#toISOString). */
  readonly startedAt?: string;
  readonly finishedAt?: string;
  /** Starter template and day it was started from, if any (src/data/templates.ts ids). */
  readonly templateId?: string;
  readonly templateDayId?: string;
}

/** The protein counter reached the day's target (once per day is enough; repeats are ignored). */
export interface ProteinTargetReachedEvent {
  readonly type: 'protein_target_reached';
  readonly date: LocalDate;
}

/**
 * A protein quick-add (M3): grams added to the local date's counter; the day's total is the sum
 * of its protein_added events. Replay ignores these. The add that brings the total to the
 * target also logs a protein_target_reached (protein.ts proteinAddEvents).
 */
export interface ProteinAddedEvent {
  readonly type: 'protein_added';
  readonly date: LocalDate;
  readonly grams: number;
}

/** The week's side mission, drawn once (seed = install id + week start) and saved. */
export interface SideMissionAssignedEvent {
  readonly type: 'side_mission_assigned';
  /** Monday of the mission's week. Also the event's date. */
  readonly weekStart: LocalDate;
  readonly missionId: string;
}

/** Spend: buy one streak freeze for tuning.freezes.price. */
export interface FreezeBoughtEvent {
  readonly type: 'freeze_bought';
  readonly date: LocalDate;
}

export type DomainEvent =
  | QuestSetSavedEvent
  | QuestCompletedEvent
  | WorkoutFinishedEvent
  | ProteinTargetReachedEvent
  | ProteinAddedEvent
  | SideMissionAssignedEvent
  | FreezeBoughtEvent;

export interface InitialState {
  /** Training weekdays (Date#getDay numbering); the rest are rest days. */
  readonly trainingDays: readonly Weekday[];
  /** First local day the replay covers (install day). Events before it are ignored. */
  readonly startDate: LocalDate;
}

export type LedgerSource =
  | 'quest'
  | 'all_quests_bonus'
  | 'workout'
  | 'pr'
  | 'side_mission'
  | 'streak_milestone'
  | 'freeze_bought';

export interface LedgerLine {
  readonly date: LocalDate;
  readonly source: LedgerSource;
  /** Positive for earns, negative for spends. */
  readonly points: number;
  /**
   * quest: quest id; pr: exercise id; side_mission: mission id;
   * streak_milestone: milestone days as a string ('7'); absent for the other sources.
   */
  readonly ref?: string;
}

/** How a finished day stands for the streak. 'open' = last day of the replay, not yet missed. */
export type DayOutcome = 'counted' | 'covered' | 'missed' | 'open';

/** State after all of one day's events. */
export interface DayResult {
  readonly date: LocalDate;
  readonly balance: number;
  readonly streak: number;
  readonly freezes: number;
  /** Companion swole level 0..4. */
  readonly swoleLevel: number;
  /** That day's ledger lines, in the order their causing events were applied. */
  readonly ledger: readonly LedgerLine[];
}

export interface ReplayResult {
  /** One entry per local day, startDate .. the latest event date, in order. */
  readonly days: readonly DayResult[];
}
