// Every tunable number lives here. Assumed values carry `// ASSUMED: <what>`.
// Later milestones fill this file in.

/** Day-of-week numbers as returned by Date#getDay(): 0 = Sunday ... 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Training schedule used before onboarding exists (M0-M5): Mon/Wed/Fri (PLAN design calls). */
export const DEFAULT_TRAINING_DAYS: readonly Weekday[] = [1, 3, 5];

/** How often (ms) open screens re-read the clock to catch the local date rolling over. */
export const TODAY_REFRESH_MS = 30_000; // ASSUMED: 30 s is fresh enough; no design figure.

/** Sets per exercise when a starter template is started (M2 Log). */
export const DEFAULT_SETS_PER_EXERCISE = 3; // ASSUMED: 3 working sets; design silent.

/** Limits on a user-created template (M3 Log templates). */
export const TEMPLATE_NAME_MAX_LENGTH = 40; // ASSUMED: 40 characters fits a button line; design silent.
export const TEMPLATE_MAX_EXERCISES = 20; // ASSUMED: 20 exercises, well past any real session; design silent.
export const TEMPLATE_MAX_SETS = 10; // ASSUMED: at most 10 set rows per exercise in a template; design silent.

/** Empty set rows on an exercise added to a workout by hand (M2 Log). */
export const NEW_EXERCISE_SETS = 1; // ASSUMED: one row, more via "add set" (Hevy/Strong style); design silent.

/** Rest timer countdown started when a set is completed (M2 Log). */
export const REST_TIMER_DEFAULT_SECONDS = 90; // ASSUMED: 90 s, a common hypertrophy default; design silent.

/** Workouts shown in the Log home "recent" list (M2 Log). */
export const RECENT_WORKOUTS_LIMIT = 10; // ASSUMED: 10 rows; design says only "recent workouts below".

/**
 * A PR needs the estimated 1RM to beat the earlier best by more than this (kg). Guards against
 * phantom PRs from display rounding: lb is shown to 0.1 lb, so re-typing a shown weight drifts
 * the stored kg by up to 0.05 lb = 0.0227 kg, times the Epley factor (1 + reps/30): 0.045 kg at
 * 30 reps, 0.1 kg only past ~100 reps. Real steps are bigger: a 0.5 kg plate adds >= 0.5,
 * 1 lb adds >= 0.45, one more rep adds weight/30 (> 0.1 above 3 kg).
 */
export const PR_MIN_E1RM_GAIN_KG = 0.1; // ASSUMED: 0.1 kg e1RM; design silent (M3 lb-rounding fix).

/** Daily protein goal (M3 protein counter); reaching it completes the "hit protein" quest. */
export const PROTEIN_TARGET_G = 150; // ASSUMED: 150 g a day; snapshot says only "daily goal"
/** Protein quick-add buttons, in grams (M3). */
export const PROTEIN_QUICK_ADD_G: readonly number[] = [10, 30]; // snapshot: "+10g / +30g buttons"

/** Weight unit shown and typed in the app (weights are always stored in kg). */
export const DEFAULT_WEIGHT_UNIT: 'kg' | 'lb' = 'kg'; // PLAN M3: "kg/lb setting ... stored in kg"; default kg ASSUMED (design lists the toggle as TBD)

/** Companion before the user picks one (M4 companion pick: Bro, Sis or neutral). */
export const DEFAULT_COMPANION_PICK: 'bro' | 'sis' | 'neutral' = 'neutral'; // ASSUMED: neutral until picked; design says only "pick your companion"
/** Longest companion name, in characters after trimming (M4). */
export const COMPANION_NAME_MAX_LENGTH = 20; // ASSUMED: 20 characters fits the panel line; design silent.

/**
 * Plate calculator setup per unit (M3 Log), in that unit: the bar, and the plate sizes available
 * for one side of the bar (each size usable any number of times). Matches domain `PlateSetup`.
 */
export const PLATE_SETUP: {
  readonly [U in 'kg' | 'lb']: { readonly bar: number; readonly plates: readonly number[] };
} = {
  kg: {
    bar: 20, // ASSUMED: standard 20 kg Olympic bar; design silent
    plates: [25, 20, 15, 10, 5, 2.5, 1.25], // ASSUMED: common commercial-gym kg set; design silent
  },
  lb: {
    bar: 45, // ASSUMED: standard 45 lb Olympic bar; design silent
    plates: [45, 35, 25, 10, 5, 2.5], // ASSUMED: common commercial-gym lb set; design silent
  },
};

/** Plate calculator input cap per unit (display unit): heavier entries get a message, no math. */
export const PLATE_CALC_MAX: { readonly [U in 'kg' | 'lb']: number } = {
  kg: 500, // ASSUMED: above any realistic barbell load; caps the calculator's work; design silent
  lb: 1100, // ASSUMED: ~500 kg in lb; design silent
};

// ---------------------------------------------------------------------------
// M1 rules engine. The domain reads these only through the `TUNING` object (or a test's copy),
// passed in as an argument: `replay(events, initialState, TUNING)`.
// FROZEN for the M1 scenario (src/domain/__tests__/scenario.frozen.ts): do not change any
// value the scenario uses after the M1 first-chunk commit.
// ---------------------------------------------------------------------------

export interface StreakMilestone {
  /** Streak length (counted days) that triggers the award. */
  readonly days: number;
  readonly points: number;
}

/** What a weekly side mission counts, Monday 00:00 local to Sunday 23:59 local. */
export type SideMissionKind =
  | 'workout_days' // local days with at least one workout_finished event
  | 'protein_days' // local days with a protein_target_reached event
  | 'prs'; // PRs detected that week (counted even past the daily PR award cap)

export interface SideMissionDef {
  /** Stable id: saved in side_mission_assigned events. Never rename. */
  readonly id: string;
  readonly kind: SideMissionKind;
  readonly target: number;
}

export interface Tuning {
  readonly points: {
    readonly quest: number;
    readonly allQuestsBonus: number;
    readonly workout: number;
    readonly pr: number;
    readonly sideMission: number;
  };
  readonly streakMilestones: readonly StreakMilestone[];
  /** N: a day counts for the streak when at least this many of its quests are done. */
  readonly streakMinQuests: number;
  readonly questsPerDay: { readonly min: number; readonly max: number };
  readonly prAwardsPerDay: number;
  readonly freezes: {
    readonly starting: number;
    readonly maxHeld: number;
    readonly price: number;
  };
  readonly swole: {
    /** Swole XP gained on a counted day. */
    readonly xpPerCountedDay: number;
    /** Swole XP lost on a missed day not covered by a freeze (floor 0). */
    readonly decayPerMissedDay: number;
    /** XP needed for levels 1..4 (level = how many thresholds xp >= ). Ascending. */
    readonly thresholds: readonly number[];
    /** XP never exceeds this. */
    readonly xpCap: number;
  };
  readonly sideMissions: readonly SideMissionDef[];
}

export const TUNING: Tuning = {
  points: {
    quest: 10, // snapshot: "Each daily quest 10"
    allQuestsBonus: 25, // snapshot: "All of today's quests +25 bonus"
    workout: 30, // snapshot: "Log a workout 30, max once per day"
    pr: 50, // snapshot: "New PR 50"
    sideMission: 150, // ASSUMED: 150 for every mission, within the snapshot's 100-200
  },
  streakMilestones: [
    { days: 7, points: 50 }, // ASSUMED: points instead of a chest (PLAN design call)
    { days: 30, points: 150 }, // ASSUMED: points instead of a chest (PLAN design call)
    { days: 100, points: 500 }, // ASSUMED: points instead of a chest (PLAN design call)
  ],
  streakMinQuests: 3, // ASSUMED: N = 3 (snapshot says "N TBD"; PLAN default 3)
  questsPerDay: { min: 3, max: 5 }, // snapshot: "3-5 quests"
  prAwardsPerDay: 3, // PLAN design call default; snapshot only says "daily caps on logging points"
  freezes: {
    starting: 0, // ASSUMED: STARTING_FREEZES = 0 (PLAN design call)
    maxHeld: 2, // ASSUMED: at most 2 freezes held (Duolingo-like); design silent
    price: 100, // ASSUMED: 100 points per freeze; snapshot says prices TBD
  },
  swole: {
    xpPerCountedDay: 1, // ASSUMED: +1 swole XP per counted day; design says only "consistency"
    decayPerMissedDay: 3, // ASSUMED: -3 XP per uncovered missed day; snapshot says "Rate TBD"
    thresholds: [3, 7, 14, 21], // ASSUMED: XP for levels 1-4; design silent
    xpCap: 21, // ASSUMED: cap at the level-4 threshold so decay bites at the top; design silent
  },
  sideMissions: [
    { id: 'log_3_workouts', kind: 'workout_days', target: 3 }, // snapshot example "log 3 workouts"
    { id: 'protein_5_days', kind: 'protein_days', target: 5 }, // snapshot example "hit protein 5/7 days"
    { id: 'pr_anything', kind: 'prs', target: 1 }, // snapshot example "PR anything"
  ],
};
