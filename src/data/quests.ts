// Daily quest catalog (Run 1). Ids are stable: they are saved in quest_set_saved and
// quest_completed events and used by the frozen M1 scenario. Never rename an id.
// Copy follows the snapshot Tone section; no "bro" in shared copy (companion is pick-your-own).

export type QuestPool = 'fitness' | 'life' | 'goofy' | 'rest' | 'special';

export interface QuestDef {
  readonly id: string;
  readonly pool: QuestPool;
  readonly title: string;
}

/** Quests the domain completes from events, never from a tap (PLAN "Quest completion"). */
export const QUEST_LOG_WORKOUT = 'log_workout'; // completed by a workout_finished event
export const QUEST_HIT_PROTEIN = 'hit_protein'; // completed by a protein_target_reached event
/** Pre-ticked by onboarding on the install day; takes one drawn slot. */
export const QUEST_DOWNLOADED_APP = 'downloaded_app';

export const QUESTS: readonly QuestDef[] = [
  // Fitness (training days). log_workout is always in a training-day set.
  { id: QUEST_LOG_WORKOUT, pool: 'fitness', title: 'Log a workout' },
  { id: QUEST_HIT_PROTEIN, pool: 'fitness', title: 'Hit protein' },
  { id: 'steps_8k', pool: 'fitness', title: '8k steps' },
  { id: 'stretch_5min', pool: 'fitness', title: 'Stretch 5 min' },
  // Life (any day)
  { id: 'water_2l', pool: 'life', title: 'Drink 2L water' },
  { id: 'sleep_7h', pool: 'life', title: 'Sleep 7h' },
  { id: 'make_bed', pool: 'life', title: 'Make your bed' },
  // Goofy (any day)
  { id: 'gym_meme', pool: 'goofy', title: 'Send a friend a gym meme' },
  { id: 'eat_vegetable', pool: 'goofy', title: 'Eat a vegetable on purpose' },
  { id: 'no_skip_leg_day', pool: 'goofy', title: "Don't skip leg day" },
  // Rest day (replaces Fitness on rest days). hit_protein is always in a rest-day set.
  { id: 'rest_walk', pool: 'rest', title: 'Go for a walk' },
  { id: 'rest_stretch', pool: 'rest', title: 'Stretch' },
  // Special
  { id: QUEST_DOWNLOADED_APP, pool: 'special', title: 'Downloaded the app' },
];
