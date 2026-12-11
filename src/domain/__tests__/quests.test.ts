import { TUNING, type Tuning } from '../../config/tuning';
import { QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT, QUESTS } from '../../data/quests';
import { localDateKey } from '../dates';
import { dateRange, isTrainingDay } from '../days';
import { completedQuests, drawQuestSet, savedQuestSet } from '../quests';
import type { DomainEvent } from '../types';

const poolOf = new Map(QUESTS.map((q) => [q.id, q.pool]));
const withQuestsPerDay = (min: number, max: number): Tuning => ({ ...TUNING, questsPerDay: { min, max } });
const seeds = Array.from({ length: 400 }, (_, i) => `install-${i}`);
const DATE = '2026-06-01';

describe('drawQuestSet', () => {
  it('is deterministic: same install id + date + day type -> same set (stable across restarts)', () => {
    for (const seed of seeds.slice(0, 50)) {
      for (const training of [true, false]) {
        const a = drawQuestSet(seed, DATE, training, false, TUNING);
        const b = drawQuestSet(seed, DATE, training, false, TUNING);
        expect(b).toEqual(a);
      }
    }
  });

  it('varies with the install id and with the date', () => {
    const byInstall = new Set(seeds.map((s) => drawQuestSet(s, DATE, true, false, TUNING).join(',')));
    expect(byInstall.size).toBeGreaterThan(20);
    const byDate = new Set(
      dateRange('2026-06-01', '2026-08-31').map((d) => drawQuestSet('one', d, true, false, TUNING).join(',')),
    );
    expect(byDate.size).toBeGreaterThan(20);
  });

  it('training day: always log_workout, others from Fitness/Life/Goofy only', () => {
    for (const seed of seeds) {
      const set = drawQuestSet(seed, DATE, true, false, TUNING);
      expect(set).toContain(QUEST_LOG_WORKOUT);
      for (const id of set) expect(['fitness', 'life', 'goofy']).toContain(poolOf.get(id));
    }
  });

  it('rest day: always hit_protein, no training Fitness quests, others from Rest/Life/Goofy', () => {
    for (const seed of seeds) {
      const set = drawQuestSet(seed, DATE, false, false, TUNING);
      expect(set).toContain(QUEST_HIT_PROTEIN);
      expect(set).not.toContain(QUEST_LOG_WORKOUT);
      for (const id of set.filter((q) => q !== QUEST_HIT_PROTEIN)) {
        expect(['rest', 'life', 'goofy']).toContain(poolOf.get(id));
      }
    }
  });

  it('cap: size always within tuning 3-5, no duplicates, known ids, over many seeds and both day types', () => {
    const sizes = new Set<number>();
    for (const seed of seeds) {
      for (const training of [true, false]) {
        for (const installDay of [true, false]) {
          const set = drawQuestSet(seed, DATE, training, installDay, TUNING);
          sizes.add(set.length);
          expect(set.length).toBeGreaterThanOrEqual(TUNING.questsPerDay.min);
          expect(set.length).toBeLessThanOrEqual(TUNING.questsPerDay.max);
          expect(new Set(set).size).toBe(set.length);
          for (const id of set) expect(poolOf.has(id)).toBe(true);
        }
      }
    }
    // Every allowed size actually occurs.
    expect([...sizes].sort()).toEqual([3, 4, 5]);
  });

  it('downloaded_app only on the install day, where it takes one drawn slot', () => {
    for (const seed of seeds) {
      for (const training of [true, false]) {
        const normal = drawQuestSet(seed, DATE, training, false, TUNING);
        expect(normal).not.toContain(QUEST_DOWNLOADED_APP);
        const install = drawQuestSet(seed, DATE, training, true, TUNING);
        expect(install).toContain(QUEST_DOWNLOADED_APP);
        expect(install).toContain(training ? QUEST_LOG_WORKOUT : QUEST_HIT_PROTEIN);
        expect(install.length).toBeLessThanOrEqual(TUNING.questsPerDay.max);
        expect(install.length).toBeGreaterThanOrEqual(TUNING.questsPerDay.min);
      }
    }
  });

  it('takes its counts from tuning, not hardcoded', () => {
    for (const seed of seeds.slice(0, 100)) {
      expect(drawQuestSet(seed, DATE, true, false, withQuestsPerDay(4, 4))).toHaveLength(4);
      const tiny = drawQuestSet(seed, DATE, false, true, withQuestsPerDay(2, 2));
      expect(tiny).toEqual([QUEST_DOWNLOADED_APP, QUEST_HIT_PROTEIN]);
    }
  });

  it('missed day: a day with nothing logged still has its own set, and skipping it does not shift the next draw', () => {
    // Draws are per date (seed = install id + date), never a running sequence.
    const days = dateRange('2026-06-01', '2026-06-07');
    for (const seed of seeds.slice(0, 50)) {
      const everyDay = new Map(days.map((d) => [d, drawQuestSet(seed, d, isTrainingDay(d, [1, 3, 5]), d === days[0], TUNING)]));
      // The user skips Tue-Thu (nothing drawn or logged); Friday's draw is unchanged.
      const fri = '2026-06-05';
      expect(drawQuestSet(seed, fri, true, false, TUNING)).toEqual(everyDay.get(fri));
      // The skipped Tuesday (rest) and Wednesday (training) still get the right kind of set.
      expect(everyDay.get('2026-06-02')?.[0]).toBe(QUEST_HIT_PROTEIN);
      expect(everyDay.get('2026-06-03')?.[0]).toBe(QUEST_LOG_WORKOUT);
    }
  });

  it('throws on tuning it cannot satisfy instead of breaking the cap', () => {
    expect(() => drawQuestSet('x', DATE, true, true, withQuestsPerDay(1, 1))).toThrow();
    expect(() => drawQuestSet('x', DATE, true, false, withQuestsPerDay(5, 3))).toThrow();
    expect(() => drawQuestSet('x', DATE, false, false, withQuestsPerDay(50, 50))).toThrow();
  });

  it('local-midnight boundary: Sunday 23:59 and Monday 00:00 give different days and sets', () => {
    const sun = localDateKey(new Date(2026, 5, 7, 23, 59));
    const mon = localDateKey(new Date(2026, 5, 8, 0, 0));
    expect(sun).not.toBe(mon);
    for (const seed of seeds.slice(0, 50)) {
      const sunSet = drawQuestSet(seed, sun, isTrainingDay(sun, [1, 3, 5]), false, TUNING);
      const monSet = drawQuestSet(seed, mon, isTrainingDay(mon, [1, 3, 5]), false, TUNING);
      expect(sunSet).toContain(QUEST_HIT_PROTEIN); // rest day
      expect(sunSet).not.toContain(QUEST_LOG_WORKOUT);
      expect(monSet).toContain(QUEST_LOG_WORKOUT); // training day
      expect(monSet).not.toEqual(sunSet);
      // Same instant re-read (restart at 23:59) keeps the Sunday set.
      expect(drawQuestSet(seed, localDateKey(new Date(2026, 5, 7, 23, 59, 59)), false, false, TUNING)).toEqual(
        sunSet,
      );
    }
  });
});

// ------------------------------------------------------------------------------------------
// Completion
// ------------------------------------------------------------------------------------------

const D = '2026-06-02';
const saved = (questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date: D, questIds });
const tap = (questId: string, via: 'tap' | 'auto' = 'tap'): DomainEvent => ({
  type: 'quest_completed',
  date: D,
  questId,
  via,
});
const workout: DomainEvent = { type: 'workout_finished', date: D, sets: [{ exerciseId: 'bench', weightKg: 60, reps: 5 }] };
const protein: DomainEvent = { type: 'protein_target_reached', date: D };

describe('savedQuestSet', () => {
  it('returns the saved set, or null when none was saved', () => {
    expect(savedQuestSet([saved(['a', 'b', 'c'])])).toEqual(['a', 'b', 'c']);
    expect(savedQuestSet([tap('a')])).toBeNull();
    expect(savedQuestSet([])).toBeNull();
  });

  it('a set is drawn once: a second save the same day does not replace it', () => {
    expect(savedQuestSet([saved(['a', 'b', 'c']), saved(['x', 'y', 'z'])])).toEqual(['a', 'b', 'c']);
  });
});

describe('completedQuests', () => {
  const trainingSet = ['log_workout', 'water_2l', 'gym_meme', 'steps_8k'];
  const restSet = ['hit_protein', 'rest_walk', 'make_bed'];

  it('taps complete in-set quests, in completion order', () => {
    expect(completedQuests([saved(trainingSet), tap('gym_meme'), tap('water_2l')])).toEqual(['gym_meme', 'water_2l']);
  });

  it('a quest completes at most once a day', () => {
    expect(completedQuests([saved(trainingSet), tap('water_2l'), tap('water_2l'), tap('water_2l', 'auto')])).toEqual([
      'water_2l',
    ]);
  });

  it('via auto completes like a tap (onboarding pre-tick of downloaded_app)', () => {
    const set = ['downloaded_app', 'log_workout', 'water_2l'];
    expect(completedQuests([saved(set), tap('downloaded_app', 'auto')])).toEqual(['downloaded_app']);
  });

  it('via auto completes only downloaded_app / log_workout / hit_protein; any other auto event is ignored', () => {
    const set = ['downloaded_app', 'log_workout', 'water_2l', 'gym_meme'];
    expect(completedQuests([saved(set), tap('water_2l', 'auto'), tap('gym_meme', 'auto')])).toEqual([]);
    // The same quests by tap still complete; downloaded_app by auto still completes.
    expect(completedQuests([saved(set), tap('water_2l', 'auto'), tap('water_2l'), tap('downloaded_app', 'auto')])).toEqual([
      'water_2l',
      'downloaded_app',
    ]);
    // log_workout stays event-only: an auto quest_completed does not complete it, the workout does.
    expect(completedQuests([saved(set), tap('log_workout', 'auto'), workout])).toEqual(['log_workout']);
  });

  it('a completion for a quest not in the saved set is ignored', () => {
    expect(completedQuests([saved(trainingSet), tap('make_bed'), tap('downloaded_app', 'auto')])).toEqual([]);
  });

  it('missing set: no set saved -> nothing completes', () => {
    expect(completedQuests([tap('water_2l'), workout, protein])).toEqual([]);
  });

  it('a tap before the set is saved is ignored', () => {
    expect(completedQuests([tap('water_2l'), saved(trainingSet), tap('gym_meme')])).toEqual(['gym_meme']);
  });

  it('log_workout completes only from workout_finished', () => {
    expect(completedQuests([saved(trainingSet), tap('log_workout')])).toEqual([]);
    expect(completedQuests([saved(trainingSet), tap('log_workout', 'auto')])).toEqual([]);
    expect(completedQuests([saved(trainingSet), workout, workout])).toEqual(['log_workout']);
  });

  it('hit_protein completes only from protein_target_reached, once', () => {
    expect(completedQuests([saved(restSet), tap('hit_protein')])).toEqual([]);
    expect(completedQuests([saved(restSet), protein, protein])).toEqual(['hit_protein']);
  });

  it('auto events do not complete a quest that is not in the set', () => {
    // Rest day without log_workout: the workout still happened, but no quest completes.
    expect(completedQuests([saved(restSet), workout])).toEqual([]);
    // Training set without hit_protein.
    expect(completedQuests([saved(trainingSet), protein])).toEqual([]);
  });

  it('a workout or protein event logged before the set is saved still completes its quest', () => {
    expect(completedQuests([workout, saved(trainingSet), tap('water_2l')])).toEqual(['log_workout', 'water_2l']);
    expect(completedQuests([protein, saved(restSet)])).toEqual(['hit_protein']);
  });

  it('cap: completed never exceeds the set, all done = whole set', () => {
    const events = [saved(restSet), protein, tap('rest_walk'), tap('make_bed'), tap('make_bed'), tap('gym_meme')];
    const done = completedQuests(events);
    expect(done).toHaveLength(restSet.length);
    expect([...done].sort()).toEqual([...restSet].sort());
  });
});
