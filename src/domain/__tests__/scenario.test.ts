// M1 FROZEN SCENARIO. Never edit after the M1 first-chunk commit. The last M1 chunk
// `git mv`s it to scenario.test.ts with no content change, and it must pass.
// It calls exactly one domain entry point: replay(events, initialState, tuning).
//
// ============================================================================================
// RULE SPEC (the interpretations every M1 module implements; numbers come from TUNING)
// ============================================================================================
// R1  Dates. Every event carries a local date 'YYYY-MM-DD'. replay covers every local day from
//     initialState.startDate to the latest event date, inclusive, one DayResult per day, in
//     order. A side_mission_assigned event's date is its `weekStart`. Local dates parse as
//     local: new Date(y, m-1, d), never new Date('YYYY-MM-DD') (that is UTC). Events dated
//     before startDate are ignored. Events are grouped by date; within a
//     date they apply in array order. Each DayResult is the state after all that day's events.
// R2  Training vs rest day: the date's weekday (Date#getDay of the local-parsed date, see R1) is in initialState.trainingDays.
//     The day type only shapes the quest draw; replay scores whatever set was saved.
// R3  Quest set: the quest_set_saved event for that date. No saved set = no quests that day.
// R4  Quest completion: a quest counts only if it is in that day's set, and at most once a day.
//     quest_completed (via 'tap' or 'auto', no difference in scoring) completes its quest id.
//     workout_finished completes 'log_workout'; protein_target_reached completes 'hit_protein'
//     (if in the set). log_workout completes only from workout_finished and hit_protein only
//     from protein_target_reached; a quest_completed (tap) for those two ids is ignored. A
//     quest_completed for a quest not in that day's saved set, or before the set is saved, is
//     ignored. (This scenario never relies on those ignores: every event is in-set, after the
//     set is saved, and no tap uses log_workout/hit_protein.) Each completed quest: one 'quest' line, tuning.points.quest, ref = id.
// R5  All-quests bonus: when every quest in that day's saved set is completed, one
//     'all_quests_bonus' line, tuning.points.allQuestsBonus, once per day.
// R6  Workout: the first workout_finished of a day earns one 'workout' line,
//     tuning.points.workout. Later workouts that day earn no workout points (PRs still count).
//     A workout on a rest day earns the workout points too (no log_workout quest in that set).
// R7  PRs: Epley e1RM = weightKg * (1 + reps / 30). Per exercise per workout, the session's best
//     set e1RM is compared with the best e1RM from ALL earlier workouts (any earlier day or
//     earlier in the same day); strictly greater = PR. The first workout containing an exercise
//     is its baseline, never a PR. Max one PR per exercise per workout. Each PR earns one 'pr'
//     line, tuning.points.pr, ref = exercise id, at most tuning.prAwardsPerDay awards per day
//     (in event order, exercises in order of first appearance in the sets). Bests update
//     regardless of the cap.
// R8  Missed day: a day with fewer than N = tuning.streakMinQuests quests completed (R4).
//     A rest day counts exactly like a training day: >= N of its own quests done = counted.
//     Points earned on a missed day still count, including on a freeze-covered day (R9); its
//     workouts, protein and PRs also still count toward that week's side mission (R13).
// R9  Streak (end of each day): counted -> streak + 1. Missed and a freeze held -> 'covered':
//     one freeze used, streak unchanged (neither grows nor resets). Missed, no freeze ->
//     streak = 0. The latest day in the replay is "open": with fewer than N quests it is not
//     yet missed (streak unchanged, no freeze used, no swole decay); with >= N it counts.
// R10 Streak milestones: when the streak becomes exactly a milestone's days (7/30/100), one
//     'streak_milestone' line that day, ref = String(days), points from tuning. It pays only on
//     the day the streak increments to exactly 7/30/100; a streak held at a milestone value
//     through a freeze-covered day does not pay again. Pays every time a streak run reaches
//     it (after a reset, reaching 7 again pays again).
// R11 Freezes: start at tuning.freezes.starting. freeze_bought spends tuning.freezes.price:
//     one 'freeze_bought' line with points = -price and one more held freeze. It fails and
//     changes nothing (no line, no freeze) if balance < price or freezes == maxHeld.
//     A freeze held at the end of a missed day covers it automatically (R9).
// R12 Balance: running sum of ledger lines; never negative (spends that cannot be paid fail).
// R13 Side mission: one per week, Monday..Sunday, from side_mission_assigned (weekStart =
//     Monday; compute weeks from local-parsed dates, see R1). Freeze-covered days count too. Progress counts that week's days: 'workout_days' = days with >= 1
//     workout_finished; 'protein_days' = days with a protein_target_reached; 'prs' = PRs
//     detected (R7, counted even past the award cap). On the date progress first reaches
//     target (or the assignment date, if later), one 'side_mission' line,
//     tuning.points.sideMission, ref = mission id. Once per week. Unfinished missions just
//     lapse on Sunday; nothing carries over.
// R14 Swole ("recent consistency"): a hidden swole XP, starting at 0. End of each day:
//     counted -> xp = min(xpCap, xp + xpPerCountedDay); missed (not covered) ->
//     xp = max(0, xp - decayPerMissedDay); covered or open-and-not-counted -> unchanged.
//     swoleLevel = number of tuning.swole.thresholds T with xp >= T (0..4).
//     With TUNING: +1 per counted day, -3 per uncovered missed day, thresholds [3, 7, 14, 21],
//     cap 21. So level 1 at xp >= 3, 2 at >= 7, 3 at >= 14, 4 at >= 21.
// R15 Ledger order within a day follows event order, but this scenario compares each day's
//     lines as a multiset of {date, source, ref, points}.
//
// ============================================================================================
// THE USER. Start Monday 2026-06-01; day n = 2026-06-n; day 30 = Tuesday 2026-06-30.
// Training Mon/Wed/Fri: days 1,3,5,8,10,12,15,17,19,22,24,26,29. All others are rest days.
// Side-mission weeks: W1 1-7, W2 8-14, W3 15-21, W4 22-28, W5 29-30 (partial).
// TUNING used: quest 10, bonus 25, workout 30, PR 50, side mission 150, milestone 7 = 50,
// N = 3, starting freezes 0, max 2, freeze price 100, PR cap 3/day, swole as R14.
// Exercises: e1RM values below. bench 60x5 = 60*(35/30) = 70.000; bench 62.5x5 = 72.917;
// bench 65x3 = 65*1.1 = 71.500; bench 60x8 = 60*(38/30) = 76.000; squat 80x5 = 93.333;
// squat 85x5 = 99.167; deadlift 100x5 = 116.667.
// ============================================================================================

import { TUNING } from '../../config/tuning';
import { replay } from '../replay';
import type { DomainEvent, InitialState, LedgerLine, LedgerSource, WorkoutSet } from '../types';

const day = (n: number): string => `2026-06-${String(n).padStart(2, '0')}`;

const questSet = (n: number, questIds: string[]): DomainEvent => ({
  type: 'quest_set_saved',
  date: day(n),
  questIds,
});
const tap = (n: number, questId: string): DomainEvent => ({
  type: 'quest_completed',
  date: day(n),
  questId,
  via: 'tap',
});
const workout = (n: number, sets: WorkoutSet[]): DomainEvent => ({
  type: 'workout_finished',
  date: day(n),
  sets,
});
const protein = (n: number): DomainEvent => ({ type: 'protein_target_reached', date: day(n) });
const mission = (n: number, missionId: string): DomainEvent => ({
  type: 'side_mission_assigned',
  weekStart: day(n),
  missionId,
});
const freezeBought = (n: number): DomainEvent => ({ type: 'freeze_bought', date: day(n) });

const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({
  exerciseId,
  weightKg,
  reps,
});
/** The standard session: bench 60x5 (70.000), squat 80x5 (93.333). Never a PR after day 1. */
const standard = (): WorkoutSet[] => [set('bench', 60, 5), set('squat', 80, 5)];

const initialState: InitialState = { trainingDays: [1, 3, 5], startDate: day(1) };

// Per day: what happens, points earned that day (D) and running balance (B), quests done (q),
// outcome, streak (S), freezes (F), swole xp (X) and level (L).
const events: DomainEvent[] = [
  // Day 1, Mon, training. W1 mission log_3_workouts. Install day: downloaded_app pre-ticked.
  // Set of 4, all done. Workout = baseline for bench and squat (first session: never a PR).
  // D = workout 30 + 4 quests 40 + bonus 25 = 95. B = 95. q=4 counted. S=1 F=0 X=1 L=0.
  // W1 workout days: 1.
  mission(1, 'log_3_workouts'),
  questSet(1, ['downloaded_app', 'log_workout', 'water_2l', 'gym_meme']),
  { type: 'quest_completed', date: day(1), questId: 'downloaded_app', via: 'auto' },
  workout(1, standard()),
  tap(1, 'water_2l'),
  tap(1, 'gym_meme'),

  // Day 2, Tue, rest. Set of 3, all done.
  // D = 3 quests 30 + bonus 25 = 55. B = 95 + 55 = 150. counted. S=2 X=2 L=0.
  questSet(2, ['hit_protein', 'rest_walk', 'make_bed']),
  protein(2),
  tap(2, 'rest_walk'),
  tap(2, 'make_bed'),

  // Day 3, Wed, training. Set of 4, 3 done (eat_vegetable not): no bonus.
  // Workout equals the earlier best (70.000 = 70.000, 93.333 = 93.333): not strictly greater, no PR.
  // D = workout 30 + 3 quests 30 = 60. B = 150 + 60 = 210. counted. S=3 X=3 L=1.
  // W1 workout days: 1, 3.
  questSet(3, ['log_workout', 'steps_8k', 'sleep_7h', 'eat_vegetable']),
  workout(3, standard()),
  tap(3, 'steps_8k'),
  tap(3, 'sleep_7h'),

  // Day 4, Thu, rest. Set of 3, all done.
  // D = 30 + 25 = 55. B = 210 + 55 = 265. counted. S=4 X=4 L=1.
  questSet(4, ['hit_protein', 'rest_stretch', 'water_2l']),
  protein(4),
  tap(4, 'rest_stretch'),
  tap(4, 'water_2l'),

  // Day 5, Fri, training. Set of 3, all done. No PR (standard session).
  // W1 workout days: 1, 3, 5 = 3 = target -> side mission log_3_workouts pays 150 today.
  // D = workout 30 + 3 quests 30 + bonus 25 + mission 150 = 235. B = 265 + 235 = 500.
  // counted. S=5 X=5 L=1.
  questSet(5, ['log_workout', 'hit_protein', 'make_bed']),
  workout(5, standard()),
  protein(5),
  tap(5, 'make_bed'),

  // Day 6, Sat, rest. Set of 4, 3 done (no_skip_leg_day not): no bonus.
  // D = 30. B = 500 + 30 = 530. counted. S=6 X=6 L=1.
  questSet(6, ['hit_protein', 'rest_walk', 'no_skip_leg_day', 'sleep_7h']),
  protein(6),
  tap(6, 'rest_walk'),
  tap(6, 'sleep_7h'),

  // Day 7, Sun, rest. Set of 3, all done. Streak becomes 7 -> milestone 50.
  // D = 30 + bonus 25 + milestone 50 = 105. B = 530 + 105 = 635. counted. S=7 X=7 L=2.
  questSet(7, ['hit_protein', 'rest_stretch', 'gym_meme']),
  protein(7),
  tap(7, 'rest_stretch'),
  tap(7, 'gym_meme'),

  // Day 8, Mon, training. W2 mission protein_5_days. THE SINGLE MISSED DAY.
  // Set of 4; done: log_workout (from the workout), water_2l = 2 < N=3 -> missed, no freeze
  // held (F=0) -> streak resets. Points still land. No PR (standard session).
  // D = workout 30 + 2 quests 20 = 50. B = 635 + 50 = 685. missed. S=0 F=0
  // X = 7 - 3 = 4, L=1.
  mission(8, 'protein_5_days'),
  questSet(8, ['log_workout', 'steps_8k', 'water_2l', 'eat_vegetable']),
  workout(8, standard()),
  tap(8, 'water_2l'),

  // Day 9, Tue, rest. Set of 3, all done. W2 protein days: 9.
  // D = 30 + 25 = 55. B = 685 + 55 = 740. counted. S=1 X=5 L=1.
  questSet(9, ['hit_protein', 'rest_walk', 'make_bed']),
  protein(9),
  tap(9, 'rest_walk'),
  tap(9, 'make_bed'),

  // Day 10, Wed, training. PR DAY 1. Set of 3, all done.
  // Bench sets: 60x5 = 70.000, 62.5x5 = 72.917, 65x3 = 71.500. Session best 72.917 > earlier
  // best 70.000 -> bench PR (one per exercise per session). Squat 80x5 = 93.333, equal -> no PR.
  // Bench best is now 72.917; squat best 93.333.
  // D = workout 30 + 3 quests 30 + bonus 25 + PR 50 = 135. B = 740 + 135 = 875.
  // counted. S=2 X=6 L=1. (W2 mission is protein, so the PR does not complete it.)
  questSet(10, ['log_workout', 'stretch_5min', 'sleep_7h']),
  workout(10, [set('bench', 60, 5), set('bench', 62.5, 5), set('bench', 65, 3), set('squat', 80, 5)]),
  tap(10, 'stretch_5min'),
  tap(10, 'sleep_7h'),

  // Day 11, Thu, rest. Set of 4, 3 done (gym_meme not): no bonus. W2 protein days: 9, 11.
  // D = 30. B = 875 + 30 = 905. counted. S=3 X=7 L=2.
  questSet(11, ['hit_protein', 'rest_stretch', 'water_2l', 'gym_meme']),
  protein(11),
  tap(11, 'rest_stretch'),
  tap(11, 'water_2l'),

  // Day 12, Fri, training. Set of 3, all done. Standard session: bench 70.000 < 72.917, no PR.
  // D = 30 + 30 + 25 = 85. B = 905 + 85 = 990. counted. S=4 X=8 L=2.
  questSet(12, ['log_workout', 'make_bed', 'eat_vegetable']),
  workout(12, standard()),
  tap(12, 'make_bed'),
  tap(12, 'eat_vegetable'),

  // Days 13-15: THE 3-MISSED-DAY STRETCH, no freeze held. Sets saved, nothing done.
  // Day 13, Sat, rest: D=0 B=990 missed S=0 X = 8 - 3 = 5, L=1.
  // Day 14, Sun, rest: D=0 B=990 missed S=0 X = 5 - 3 = 2, L=0.
  //   W2 ends: protein days 9, 11 = 2 < 5 -> mission lapses, no payout.
  // Day 15, Mon, training (no workout): D=0 B=990 missed S=0 X = max(0, 2 - 3) = 0 (floor), L=0.
  //   W3 mission log_3_workouts assigned.
  questSet(13, ['hit_protein', 'rest_walk', 'sleep_7h']),
  questSet(14, ['hit_protein', 'rest_stretch', 'make_bed']),
  mission(15, 'log_3_workouts'),
  questSet(15, ['log_workout', 'steps_8k', 'water_2l']),

  // Day 16, Tue, rest. Set of 3, all done.
  // D = 30 + 25 = 55. B = 990 + 55 = 1045. counted. S=1 X=1 L=0.
  questSet(16, ['hit_protein', 'rest_walk', 'water_2l']),
  protein(16),
  tap(16, 'rest_walk'),
  tap(16, 'water_2l'),

  // Day 17, Wed, training. Set of 4, 3 done (gym_meme not): no bonus. Standard, no PR.
  // W3 workout days: 17.
  // D = workout 30 + 3 quests 30 = 60. B = 1045 + 60 = 1105. counted. S=2 X=2 L=0.
  questSet(17, ['log_workout', 'hit_protein', 'sleep_7h', 'gym_meme']),
  workout(17, standard()),
  protein(17),
  tap(17, 'sleep_7h'),

  // Day 18, Thu, rest. Set of 3, all done. Then FREEZE BOUGHT: balance 1160 >= 100, F 0 < 2.
  // D = 30 + 25 - 100 = -45. B = 1105 + 55 - 100 = 1060. counted. S=3 F=1 X=3 L=1.
  questSet(18, ['hit_protein', 'rest_stretch', 'make_bed']),
  protein(18),
  tap(18, 'rest_stretch'),
  tap(18, 'make_bed'),
  freezeBought(18),

  // Day 19, Fri, training. Set of 3, all done. Standard, no PR. W3 workout days: 17, 19.
  // D = 30 + 30 + 25 = 85. B = 1060 + 85 = 1145. counted. S=4 F=1 X=4 L=1.
  questSet(19, ['log_workout', 'steps_8k', 'eat_vegetable']),
  workout(19, standard()),
  tap(19, 'steps_8k'),
  tap(19, 'eat_vegetable'),

  // Day 20, Sat, rest. Set of 3, all done.
  // D = 55. B = 1145 + 55 = 1200. counted. S=5 X=5 L=1.
  questSet(20, ['hit_protein', 'rest_walk', 'no_skip_leg_day']),
  protein(20),
  tap(20, 'rest_walk'),
  tap(20, 'no_skip_leg_day'),

  // Day 21, Sun, rest. Set of 4, 3 done (make_bed not): no bonus.
  // W3 ends: workout days 17, 19 = 2 < 3 -> mission lapses.
  // D = 30. B = 1200 + 30 = 1230. counted. S=6 X=6 L=1.
  questSet(21, ['hit_protein', 'rest_stretch', 'water_2l', 'make_bed']),
  protein(21),
  tap(21, 'rest_stretch'),
  tap(21, 'water_2l'),

  // Day 22, Mon, training. W4 mission pr_anything. Set of 3, all done. Standard, no PR.
  // Streak becomes 7 again (run started day 16) -> milestone 50 pays again.
  // D = 30 + 30 + 25 + 50 = 135. B = 1230 + 135 = 1365. counted. S=7 X=7 L=2.
  mission(22, 'pr_anything'),
  questSet(22, ['log_workout', 'sleep_7h', 'gym_meme']),
  workout(22, standard()),
  tap(22, 'sleep_7h'),
  tap(22, 'gym_meme'),

  // Day 23, Tue, rest. Set of 3, all done.
  // D = 55. B = 1365 + 55 = 1420. counted. S=8 X=8 L=2.
  questSet(23, ['hit_protein', 'rest_walk', 'eat_vegetable']),
  protein(23),
  tap(23, 'rest_walk'),
  tap(23, 'eat_vegetable'),

  // Day 24, Wed, training. Set of 4, 3 done (make_bed not): no bonus. Standard, no PR.
  // D = 30 + 30 = 60. B = 1420 + 60 = 1480. counted. S=9 F=1 X=9 L=2.
  questSet(24, ['log_workout', 'stretch_5min', 'water_2l', 'make_bed']),
  workout(24, standard()),
  tap(24, 'stretch_5min'),
  tap(24, 'water_2l'),

  // Day 25, Thu, rest. THE FREEZE-COVERED MISSED DAY. Only sleep_7h done: 1 < 3 -> missed,
  // freeze held -> covered: F 1 -> 0, streak stays 9, swole xp unchanged.
  // D = 10. B = 1480 + 10 = 1490. covered. S=9 F=0 X=9 L=2.
  questSet(25, ['hit_protein', 'rest_stretch', 'sleep_7h']),
  tap(25, 'sleep_7h'),

  // Day 26, Fri, training. PR DAY 2. Set of 3, all done.
  // Bench 60x8 = 76.000 > 72.917 -> PR (lighter weight, higher e1RM: Epley, not raw weight).
  // Squat 80x5 = 93.333, 85x5 = 99.167; session best 99.167 > 93.333 -> PR.
  // Deadlift 100x5: first session ever -> baseline (116.667), never a PR.
  // 2 PR awards <= cap 3. W4 pr_anything reaches 1/1 -> mission pays 150 today.
  // D = workout 30 + 3 quests 30 + bonus 25 + 2 PRs 100 + mission 150 = 335.
  // B = 1490 + 335 = 1825. counted. S=10 X=10 L=2.
  questSet(26, ['log_workout', 'hit_protein', 'steps_8k']),
  workout(26, [
    set('bench', 60, 8),
    set('squat', 80, 5),
    set('squat', 85, 5),
    set('deadlift', 100, 5),
  ]),
  protein(26),
  tap(26, 'steps_8k'),

  // Day 27, Sat, rest. Set of 4, all done.
  // D = 4 quests 40 + bonus 25 = 65. B = 1825 + 65 = 1890. counted. S=11 X=11 L=2.
  questSet(27, ['hit_protein', 'rest_walk', 'make_bed', 'gym_meme']),
  protein(27),
  tap(27, 'rest_walk'),
  tap(27, 'make_bed'),
  tap(27, 'gym_meme'),

  // Day 28, Sun, rest. Set of 3, all done. W4 ends (mission already paid day 26).
  // D = 55. B = 1890 + 55 = 1945. counted. S=12 X=12 L=2.
  questSet(28, ['hit_protein', 'rest_stretch', 'water_2l']),
  protein(28),
  tap(28, 'rest_stretch'),
  tap(28, 'water_2l'),

  // Day 29, Mon, training. W5 mission protein_5_days. Set of 3, all done.
  // Bench 60x5 = 70.000 < 76.000, squat 80x5 = 93.333 < 99.167, deadlift 100x5 = 116.667
  // equal to baseline -> no PRs. No protein event today.
  // D = 30 + 30 + 25 = 85. B = 1945 + 85 = 2030. counted. S=13 X=13 L=2.
  mission(29, 'protein_5_days'),
  questSet(29, ['log_workout', 'sleep_7h', 'eat_vegetable']),
  workout(29, [set('bench', 60, 5), set('squat', 80, 5), set('deadlift', 100, 5)]),
  tap(29, 'sleep_7h'),
  tap(29, 'eat_vegetable'),

  // Day 30, Tue, rest. Latest day (open), but 4 >= 3 done so it counts. Set of 4, all done.
  // W5 protein days: 30 = 1 < 5 -> no payout.
  // D = 40 + 25 = 65. B = 2030 + 65 = 2095. counted. S=14 F=0 X=14 L=3 (14 >= 14).
  questSet(30, ['hit_protein', 'rest_walk', 'water_2l', 'no_skip_leg_day']),
  protein(30),
  tap(30, 'rest_walk'),
  tap(30, 'water_2l'),
  tap(30, 'no_skip_leg_day'),
];

// ============================================================================================
// CROSS-CHECK of the day-30 balance by category (independent of the running sum above):
//   workouts: days 1,3,5,8,10,12,17,19,22,24,26,29 = 12 x 30 = 360
//   quests: d1 4 + d2-d7 6x3=18 -> 22; d8 2 + d9-d12 4x3=12 -> 14 (36); d13-15 0;
//           d16-d24 9x3=27 (63); d25 1 (64); d26 3, d27 4, d28 3, d29 3, d30 4 = 17 (81)
//           81 x 10 = 810
//   bonus days: 1,2,4,5,7 / 9,10,12 / 16,18,19,20 / 22,23 / 26,27,28,29,30 = 19 x 25 = 475
//   PRs: day 10 bench, day 26 bench + squat = 3 x 50 = 150
//   side missions: W1 (day 5), W4 (day 26) = 2 x 150 = 300
//   streak milestones: day 7, day 22 = 2 x 50 = 100
//   freeze bought day 18: -100
//   360 + 810 + 475 + 150 + 300 + 100 - 100 = 2095. Matches the running sum.
// Streak on day 30: days 16-24 (9 counted), day 25 covered (stays 9), days 26-30 (5) -> 14.
// Swole xp: d1-7 -> 7; d8 -> 4; d9-12 -> 8; d13 -> 5; d14 -> 2; d15 -> 0 (floor; without the
//   floor it would be -1 and day 30 would read 13); d16-24 -> 9; d25 covered -> 9;
//   d26-30 -> 14. Level after the stretch (day 15) = 0; day 30 = 3.
// ============================================================================================

type Line = { date: string; source: string; ref: string | undefined; points: number };
const norm = (lines: readonly LedgerLine[]): Line[] =>
  lines
    .map((l) => ({ date: l.date, source: l.source, ref: l.ref, points: l.points }))
    .sort((a, b) =>
      `${a.source}|${a.ref ?? ''}|${a.points}`.localeCompare(`${b.source}|${b.ref ?? ''}|${b.points}`),
    );
const line = (n: number, source: LedgerSource, points: number, ref?: string): LedgerLine => ({
  date: day(n),
  source,
  points,
  ref,
});

describe('M1 frozen scenario: 30-day user', () => {
  const result = replay(events, initialState, TUNING);
  const at = (n: number) => {
    const d = result.days[n - 1];
    expect(d.date).toBe(day(n));
    return d;
  };

  it('covers exactly days 1-30', () => {
    expect(result.days).toHaveLength(30);
    expect(result.days[0].date).toBe('2026-06-01');
    expect(result.days[29].date).toBe('2026-06-30');
  });

  it('day 30: balance 2095, streak 14, freezes 0, swole level 3', () => {
    const d30 = at(30);
    expect(d30.balance).toBe(2095);
    expect(d30.streak).toBe(14);
    expect(d30.freezes).toBe(0);
    expect(d30.swoleLevel).toBe(3);
  });

  it('swole level is 0 right after the 3-missed-day stretch (day 15)', () => {
    expect(at(15).swoleLevel).toBe(0);
  });

  it('streak and freezes at the key days', () => {
    expect(at(7).streak).toBe(7);
    expect(at(8).streak).toBe(0); // single missed day, no freeze
    expect(at(8).freezes).toBe(0);
    expect(at(15).streak).toBe(0); // end of the uncovered 3-day stretch
    expect(at(18).freezes).toBe(1); // freeze bought
    expect(at(18).balance).toBe(1060);
    expect(at(24).streak).toBe(9);
    expect(at(25).streak).toBe(9); // covered by the freeze
    expect(at(25).freezes).toBe(0);
  });

  it('ledger lines for day 1', () => {
    expect(norm(at(1).ledger)).toEqual(
      norm([
        line(1, 'workout', 30),
        line(1, 'quest', 10, 'downloaded_app'),
        line(1, 'quest', 10, 'log_workout'),
        line(1, 'quest', 10, 'water_2l'),
        line(1, 'quest', 10, 'gym_meme'),
        line(1, 'all_quests_bonus', 25),
      ]),
    );
    expect(at(1).balance).toBe(95);
  });

  it('ledger lines for day 7 (7-day streak milestone pays)', () => {
    expect(norm(at(7).ledger)).toEqual(
      norm([
        line(7, 'quest', 10, 'hit_protein'),
        line(7, 'quest', 10, 'rest_stretch'),
        line(7, 'quest', 10, 'gym_meme'),
        line(7, 'all_quests_bonus', 25),
        line(7, 'streak_milestone', 50, '7'),
      ]),
    );
    expect(at(7).balance).toBe(635);
  });

  it('ledger lines for day 30', () => {
    expect(norm(at(30).ledger)).toEqual(
      norm([
        line(30, 'quest', 10, 'hit_protein'),
        line(30, 'quest', 10, 'rest_walk'),
        line(30, 'quest', 10, 'water_2l'),
        line(30, 'quest', 10, 'no_skip_leg_day'),
        line(30, 'all_quests_bonus', 25),
      ]),
    );
  });
});
