import { formatPoints, ledgerSourceLabel } from '@/components/points-format';
import { exerciseById } from '@/data/exercises';

describe('ledgerSourceLabel', () => {
  it.each([
    [{ date: '2026-06-01', source: 'workout', points: 30 }, 'Workout'],
    [{ date: '2026-06-01', source: 'quest', points: 10, ref: 'log_workout' }, 'Quest: Log a workout'],
    [{ date: '2026-06-01', source: 'quest', points: 10, ref: 'unknown_q' }, 'Quest: unknown_q'],
    [{ date: '2026-06-01', source: 'all_quests_bonus', points: 25 }, "All of today's quests"],
    [{ date: '2026-06-01', source: 'pr', points: 50, ref: 'bench_press' }, `PR: ${exerciseById('bench_press')!.name}`],
    [{ date: '2026-06-01', source: 'side_mission', points: 150, ref: 'log_3_workouts' }, 'Side mission: Log 3 workouts'],
    [{ date: '2026-06-01', source: 'streak_milestone', points: 50, ref: '7' }, 'Streak bonus: 7 days'],
    [{ date: '2026-06-01', source: 'freeze_bought', points: -100 }, 'Streak freeze'],
  ] as const)('%o -> %s', (line, label) => {
    expect(ledgerSourceLabel(line)).toBe(label);
  });
});

describe('formatPoints', () => {
  it('signs earns and spends', () => {
    expect(formatPoints(30)).toBe('+30');
    expect(formatPoints(0)).toBe('+0');
    expect(formatPoints(-100)).toBe('-100');
  });
});
