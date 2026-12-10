// Daily quests: seeded draw and completion. Pure.

import type { Tuning } from '../config/tuning';
import type { DomainEvent, LocalDate } from './types';

/**
 * Draw a day's quest set: 3-5 ids (tuning.questsPerDay), seeded by installId + date so it is
 * stable across restarts. Training day: log_workout always + drawn Fitness/Life/Goofy.
 * Rest day: hit_protein always + drawn Rest/Life/Goofy. `installDay`: downloaded_app is
 * included and takes one drawn slot.
 */
export function drawQuestSet(
  installId: string,
  date: LocalDate,
  trainingDay: boolean,
  installDay: boolean,
  tuning: Tuning,
): string[] {
  throw new Error('not implemented');
}

/**
 * Quest ids of `questSet` completed by `dayEvents` (all events of one local date), in
 * completion order, each at most once. Taps/auto quest_completed events count for ids in the
 * set; workout_finished completes log_workout; protein_target_reached completes hit_protein.
 */
export function completedQuests(questSet: readonly string[], dayEvents: readonly DomainEvent[]): string[] {
  throw new Error('not implemented');
}
