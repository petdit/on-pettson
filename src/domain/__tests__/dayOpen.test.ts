import { TUNING } from '../../config/tuning';
import { QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT } from '../../data/quests';
import { dayOpenEvents } from '../dayOpen';
import { drawQuestSet } from '../quests';
import { drawSideMission } from '../sideMission';
import type { DomainEvent, QuestSetSavedEvent } from '../types';

const DAYS = [1, 3, 5] as const;
// 2026-05-31 is a Sunday (rest day), 2026-06-01 a Monday (training day).
const SUN_LATE = new Date(2026, 4, 31, 23, 59, 59);
const MON_MIDNIGHT = new Date(2026, 5, 1, 0, 0, 0);

const questSets = (events: readonly DomainEvent[]): QuestSetSavedEvent[] =>
  events.filter((e): e is QuestSetSavedEvent => e.type === 'quest_set_saved');

describe('dayOpenEvents', () => {
  it('first open of a day: the drawn quest set for that local date and the week mission', () => {
    const out = dayOpenEvents([], 'install-1', '2026-05-20', MON_MIDNIGHT, DAYS, TUNING);
    expect(out).toEqual([
      { type: 'quest_set_saved', date: '2026-06-01', questIds: drawQuestSet('install-1', '2026-06-01', true, false, TUNING) },
      drawSideMission('install-1', '2026-06-01', TUNING),
    ]);
    expect(questSets(out)[0].questIds).toContain(QUEST_LOG_WORKOUT);
  });

  it('already saved today: nothing new, even with another install id (never recomputed)', () => {
    const first = dayOpenEvents([], 'install-1', '2026-05-20', MON_MIDNIGHT, DAYS, TUNING);
    expect(dayOpenEvents(first, 'install-2', '2026-05-20', new Date(2026, 5, 1, 20, 0), DAYS, TUNING)).toEqual([]);
  });

  it('local-midnight boundary: 23:59:59 Sunday draws a rest set, 00:00 Monday a new training set', () => {
    const sun = dayOpenEvents([], 'id', '2026-05-20', SUN_LATE, DAYS, TUNING);
    expect(questSets(sun)).toHaveLength(1);
    expect(questSets(sun)[0].date).toBe('2026-05-31');
    expect(questSets(sun)[0].questIds).toContain(QUEST_HIT_PROTEIN);
    expect(questSets(sun)[0].questIds).not.toContain(QUEST_LOG_WORKOUT);

    const mon = dayOpenEvents(sun, 'id', '2026-05-20', MON_MIDNIGHT, DAYS, TUNING);
    expect(questSets(mon)).toHaveLength(1);
    expect(questSets(mon)[0].date).toBe('2026-06-01');
    expect(questSets(mon)[0].questIds).toContain(QUEST_LOG_WORKOUT);
    // Sunday's week (May 25) differs from Monday's (Jun 1): a new mission for the new week.
    expect(mon.filter((e) => e.type === 'side_mission_assigned')).toEqual([drawSideMission('id', '2026-06-01', TUNING)]);
  });

  it('the install day set includes downloaded_app', () => {
    const out = dayOpenEvents([], 'id', '2026-06-01', MON_MIDNIGHT, DAYS, TUNING);
    expect(questSets(out)[0].questIds).toContain(QUEST_DOWNLOADED_APP);
  });

  it('a week mission already saved is kept (a later day of the same week adds only the quest set)', () => {
    const mon = dayOpenEvents([], 'id', '2026-05-20', MON_MIDNIGHT, DAYS, TUNING);
    const tue = dayOpenEvents(mon, 'id', '2026-05-20', new Date(2026, 5, 2, 9, 0), DAYS, TUNING);
    expect(tue.map((e) => e.type)).toEqual(['quest_set_saved']);
  });
});
