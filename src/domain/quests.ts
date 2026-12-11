// Daily quests: seeded draw and completion. Pure.

import type { Tuning } from '../config/tuning';
import {
  QUEST_DOWNLOADED_APP,
  QUEST_HIT_PROTEIN,
  QUEST_LOG_WORKOUT,
  QUESTS,
  type QuestPool,
} from '../data/quests';
import type { DomainEvent, LocalDate } from './types';

/** Quests completed only by their event, never by a quest_completed (tap or auto). */
const EVENT_ONLY = new Set([QUEST_LOG_WORKOUT, QUEST_HIT_PROTEIN]);
/**
 * The only quests the app may complete automatically (PLAN): log_workout and hit_protein (from
 * their events, see EVENT_ONLY) and downloaded_app (onboarding pre-tick). A quest_completed
 * with via 'auto' for any other id is ignored; in practice only downloaded_app completes by one.
 */
const AUTO_ALLOWED = new Set([QUEST_DOWNLOADED_APP, QUEST_LOG_WORKOUT, QUEST_HIT_PROTEIN]);

const TRAINING_POOLS: readonly QuestPool[] = ['fitness', 'life', 'goofy'];
const REST_POOLS: readonly QuestPool[] = ['rest', 'life', 'goofy'];

/** 32-bit FNV-1a hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small seeded PRNG, returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draw a day's quest set: tuning.questsPerDay.min..max ids, seeded by installId + date so it
 * is stable across restarts. Training day: log_workout always + drawn Fitness/Life/Goofy.
 * Rest day: hit_protein always + drawn Rest/Life/Goofy. `installDay`: downloaded_app is
 * included and takes one drawn slot. Order: downloaded_app (if any), the anchor, then drawn.
 * Throws if tuning cannot be satisfied by the catalog (never returns a set outside the cap).
 */
export function drawQuestSet(
  installId: string,
  date: LocalDate,
  trainingDay: boolean,
  installDay: boolean,
  tuning: Tuning,
): string[] {
  const { min, max } = tuning.questsPerDay;
  const anchor = trainingDay ? QUEST_LOG_WORKOUT : QUEST_HIT_PROTEIN;
  const fixed = installDay ? [QUEST_DOWNLOADED_APP, anchor] : [anchor];
  const pools = trainingDay ? TRAINING_POOLS : REST_POOLS;
  const candidates = QUESTS.filter((q) => pools.includes(q.pool) && !fixed.includes(q.id)).map((q) => q.id);

  const maxSize = Math.min(max, fixed.length + candidates.length);
  if (min > max || max < fixed.length || min > maxSize) {
    throw new Error(
      `questsPerDay ${min}-${max} cannot be met: ${fixed.length} fixed + ${candidates.length} drawable`,
    );
  }

  const rand = mulberry32(hashString(`${installId}|${date}`));
  const lo = Math.max(min, fixed.length);
  const size = lo + Math.floor(rand() * (maxSize - lo + 1));

  // Partial Fisher-Yates over the candidates.
  const pool = [...candidates];
  const drawn: string[] = [];
  for (let i = 0; i < size - fixed.length; i++) {
    const j = i + Math.floor(rand() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
    drawn.push(pool[i]);
  }
  return [...fixed, ...drawn];
}

/** The day's saved quest set (the first quest_set_saved of the day), or null if none. */
export function savedQuestSet(dayEvents: readonly DomainEvent[]): readonly string[] | null {
  for (const e of dayEvents) if (e.type === 'quest_set_saved') return e.questIds;
  return null;
}

/**
 * Quest ids of the day's saved set completed by `dayEvents` (all events of one local date, in
 * order), in completion order, each at most once. No saved set -> none.
 * - quest_completed completes an in-set id, except log_workout / hit_protein, and only after
 *   the set is saved; via 'auto' only for downloaded_app (other auto events are ignored).
 * - workout_finished completes log_workout; protein_target_reached completes hit_protein, if in
 *   the set. One logged before the set is saved completes when the set is saved.
 */
export function completedQuests(dayEvents: readonly DomainEvent[]): string[] {
  const set = savedQuestSet(dayEvents);
  if (!set) return [];
  const done: string[] = [];
  const complete = (id: string): void => {
    if (set.includes(id) && !done.includes(id)) done.push(id);
  };
  let isSaved = false;
  let pendingWorkout = false;
  let pendingProtein = false;
  for (const e of dayEvents) {
    switch (e.type) {
      case 'quest_set_saved':
        if (!isSaved) {
          isSaved = true;
          if (pendingWorkout) complete(QUEST_LOG_WORKOUT);
          if (pendingProtein) complete(QUEST_HIT_PROTEIN);
        }
        break;
      case 'quest_completed':
        if (isSaved && !EVENT_ONLY.has(e.questId) && (e.via === 'tap' || AUTO_ALLOWED.has(e.questId))) {
          complete(e.questId);
        }
        break;
      case 'workout_finished':
        if (isSaved) complete(QUEST_LOG_WORKOUT);
        else pendingWorkout = true;
        break;
      case 'protein_target_reached':
        if (isSaved) complete(QUEST_HIT_PROTEIN);
        else pendingProtein = true;
        break;
      default:
        break;
    }
  }
  return done;
}
