// Day open (PLAN "Quest sets", "Weekly side mission"): the first time a local day is opened the
// app saves that day's drawn quest set, and the week's side mission if the week has none yet.
// A saved set or mission is never redrawn. Pure: the caller passes the clock reading.

import type { Tuning, Weekday } from '../config/tuning';
import { localDateKey } from './dates';
import { isTrainingDay, weekStartOf } from './days';
import { drawQuestSet } from './quests';
import { assignedMission, drawSideMission } from './sideMission';
import type { DomainEvent, LocalDate } from './types';

/**
 * Events to append when the app is open at `now`: the quest_set_saved for today's local date
 * if none is saved, then the week's side_mission_assigned if none is saved. Empty when both
 * exist. `installDate`: the install day's set includes downloaded_app.
 */
export function dayOpenEvents(
  events: readonly DomainEvent[],
  installId: string,
  installDate: LocalDate,
  now: Date,
  trainingDays: readonly Weekday[],
  tuning: Tuning,
): DomainEvent[] {
  const date = localDateKey(now);
  const out: DomainEvent[] = [];
  if (!events.some((e) => e.type === 'quest_set_saved' && e.date === date)) {
    const questIds = drawQuestSet(installId, date, isTrainingDay(date, trainingDays), date === installDate, tuning);
    out.push({ type: 'quest_set_saved', date, questIds });
  }
  if (!assignedMission(events, weekStartOf(date))) out.push(drawSideMission(installId, date, tuning));
  return out;
}
