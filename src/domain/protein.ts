// Protein counter (M3; PLAN "Quest completion": "hit protein" completes when the counter
// reaches the target). Persisted state is protein_added events; the add that brings a local
// day's total to the target also logs that day's protein_target_reached, which the rules engine
// turns into the hit_protein quest (quests.ts completedQuests). Pure: the caller passes the
// clock reading and the target.

import { localDateKey } from './dates';
import type { DomainEvent, LocalDate } from './types';

export interface ProteinProgress {
  readonly date: LocalDate;
  readonly totalG: number;
  readonly targetG: number;
  readonly reached: boolean;
}

/** Grams added on `date` (sum of that date's protein_added events). */
export function proteinTotal(events: readonly DomainEvent[], date: LocalDate): number {
  let total = 0;
  for (const e of events) if (e.type === 'protein_added' && e.date === date) total += e.grams;
  return total;
}

const reachedOn = (events: readonly DomainEvent[], date: LocalDate): boolean =>
  events.some((e) => e.type === 'protein_target_reached' && e.date === date);

/** The local day of `now`: its total, the target, and whether the target is reached. */
export function proteinProgress(events: readonly DomainEvent[], now: Date, targetG: number): ProteinProgress {
  const date = localDateKey(now);
  const totalG = proteinTotal(events, date);
  return { date, totalG, targetG, reached: totalG >= targetG || reachedOn(events, date) };
}

/**
 * Events to append for a quick-add of `grams` at `now`: a protein_added for the local date, and
 * a protein_target_reached if the new total reaches `targetG` and none is logged for that date
 * yet (so further adds never log a second one). Throws on non-positive or non-finite grams.
 */
export function proteinAddEvents(
  events: readonly DomainEvent[],
  grams: number,
  now: Date,
  targetG: number,
): DomainEvent[] {
  if (!Number.isFinite(grams) || grams <= 0) throw new Error(`protein add must be positive grams, got ${grams}`);
  const date = localDateKey(now);
  const out: DomainEvent[] = [{ type: 'protein_added', date, grams }];
  if (proteinTotal(events, date) + grams >= targetG && !reachedOn(events, date)) {
    out.push({ type: 'protein_target_reached', date });
  }
  return out;
}
