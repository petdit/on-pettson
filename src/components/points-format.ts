// Display helpers for points: ledger sources as readable labels, signed point amounts.

import { exerciseById } from '@/data/exercises';
import { QUESTS } from '@/data/quests';
import type { LedgerLine } from '@/domain/types';

/** Side mission display names, keyed by the stable ids in tuning.sideMissions. */
const SIDE_MISSION_NAMES: Readonly<Record<string, string>> = {
  log_3_workouts: 'Log 3 workouts',
  protein_5_days: 'Hit protein 5 days',
  pr_anything: 'PR anything',
};

/** A side mission's display name ("Log 3 workouts"); the id itself if it has none. */
export function sideMissionName(id: string): string {
  return SIDE_MISSION_NAMES[id] ?? id;
}

/** "Workout", "Quest: Drink 2L water", "PR: Bench Press", "Streak bonus: 7 days", ... */
export function ledgerSourceLabel(line: Pick<LedgerLine, 'source' | 'ref'>): string {
  const ref = line.ref ?? '';
  switch (line.source) {
    case 'workout':
      return 'Workout';
    case 'quest':
      return `Quest: ${QUESTS.find((q) => q.id === ref)?.title ?? ref}`;
    case 'all_quests_bonus':
      return "All of today's quests";
    case 'pr':
      return `PR: ${exerciseById(ref)?.name ?? ref}`;
    case 'side_mission':
      return `Side mission: ${sideMissionName(ref)}`;
    case 'streak_milestone':
      return `Streak bonus: ${ref} days`;
    case 'freeze_bought':
      return 'Streak freeze';
  }
}

/** 30 -> "+30", 0 -> "+0", -100 -> "-100". */
export function formatPoints(points: number): string {
  return points < 0 ? String(points) : `+${points}`;
}
