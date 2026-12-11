import { fireEvent, render, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import SummaryScreen from '@/app/summary';
import { TUNING } from '@/config/tuning';
import { exerciseById } from '@/data/exercises';
import type { DomainEvent, WorkoutFinishedEvent, WorkoutSet } from '@/domain/types';
import { useEventStore, useWorkoutStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: mockDismissTo, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

const BENCH = exerciseById('bench_press')!.name;
const OHP = exerciseById('overhead_press')!.name;

function workout(id: string, date: string, sets: WorkoutSet[]): WorkoutFinishedEvent {
  return {
    type: 'workout_finished',
    date,
    id,
    name: 'Push',
    startedAt: '2026-06-01T16:00:00.000Z',
    finishedAt: '2026-06-01T16:45:00.000Z',
    sets,
  };
}

const benchSets = (weightKg: number): WorkoutSet[] => [
  { exerciseId: 'bench_press', weightKg, reps: 5 },
  { exerciseId: 'overhead_press', weightKg: 40, reps: 5 },
];

function setEvents(events: DomainEvent[]): void {
  useEventStore.setState({ events, installDate: '2026-05-01', loaded: true });
}

beforeAll(async () => {
  await useEventStore.getState().load();
});

beforeEach(() => {
  mockDismissTo.mockClear();
  mockParams = {};
  setEvents([]);
  useWorkoutStore.setState({ active: null, rest: null, hydrated: true, lastFinishedId: null });
});

describe('Workout summary', () => {
  it('shows volume, time and +30 workout points for the first workout of the day', async () => {
    setEvents([workout('w1', '2026-06-01', benchSets(60))]);
    mockParams = { id: 'w1' };
    await render(<SummaryScreen />);
    expect(screen.getByTestId('screen-title-summary')).toHaveTextContent('Workout done');
    expect(screen.getByTestId('summary-workout-id')).toHaveTextContent('w1');
    expect(screen.getByTestId('summary-volume')).toHaveTextContent('500 kg'); // 60x5 + 40x5
    expect(screen.getByTestId('summary-time')).toHaveTextContent('45 min');
    expect(screen.getByTestId('summary-workout-points')).toHaveTextContent(`+${TUNING.points.workout}`, { exact: true });
    expect(screen.getByTestId('summary-points-total')).toHaveTextContent(`+${TUNING.points.workout}`, { exact: false });
  });

  it('a second workout the same day shows the not-awarded workout line', async () => {
    setEvents([workout('w1', '2026-06-01', benchSets(60)), workout('w2', '2026-06-01', benchSets(60))]);
    mockParams = { id: 'w2' };
    await render(<SummaryScreen />);
    const line = screen.getByTestId('summary-workout-points');
    expect(line).toHaveTextContent('+0 (already logged today)');
    expect(line).not.toHaveTextContent(`+${TUNING.points.workout}`, { exact: false });
    expect(screen.getByTestId('summary-points-total')).toHaveTextContent('+0', { exact: false });
  });

  it('a first-ever session has no PR and no celebration', async () => {
    setEvents([workout('w1', '2026-06-01', benchSets(60))]);
    mockParams = { id: 'w1' };
    await render(<SummaryScreen />);
    expect(screen.queryByTestId('pr-celebration')).toBeNull();
    expect(screen.queryByTestId('summary-pr-bench_press')).toBeNull();
    expect(screen.getByTestId('summary-prs-none')).toBeTruthy();
  });

  it('a heavier later session lists the PR and shows the celebration with confetti and companion', async () => {
    setEvents([workout('w1', '2026-05-29', benchSets(60)), workout('w2', '2026-06-01', benchSets(70))]);
    mockParams = { id: 'w2' };
    await render(<SummaryScreen />);
    const row = screen.getByTestId('summary-pr-bench_press');
    expect(row).toHaveTextContent(BENCH, { exact: false });
    expect(row).toHaveTextContent('70 kg x 5', { exact: false });
    expect(screen.queryByTestId('summary-pr-overhead_press')).toBeNull(); // same weight, no PR
    expect(screen.getByTestId('pr-celebration')).toBeTruthy();
    expect(screen.getByTestId('confetti')).toBeTruthy();
    expect(screen.getByTestId('companion-flex')).toBeTruthy();
    expect(screen.getByTestId('summary-points-total')).toHaveTextContent(
      `+${TUNING.points.workout + TUNING.points.pr}`,
      { exact: false },
    );
  });

  it('"Post this?" shows coming soon', async () => {
    setEvents([workout('w1', '2026-05-29', benchSets(60)), workout('w2', '2026-06-01', benchSets(70))]);
    mockParams = { id: 'w2' };
    await render(<SummaryScreen />);
    expect(screen.queryByTestId('pr-post-coming-soon')).toBeNull();
    await fireEvent.press(screen.getByTestId('pr-post'));
    expect(screen.getByTestId('pr-post-coming-soon')).toHaveTextContent(/coming soon/i);
  });

  it('an unknown id still renders and goes back to the Log', async () => {
    mockParams = { id: 'nope' };
    await render(<SummaryScreen />);
    expect(screen.getByTestId('summary-missing')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('summary-back'));
    expect(mockDismissTo).toHaveBeenCalledWith('/log');
  });

  it('never hardcodes "bro"', async () => {
    setEvents([workout('w1', '2026-05-29', benchSets(60)), workout('w2', '2026-06-01', benchSets(70))]);
    mockParams = { id: 'w2' };
    await render(<SummaryScreen />);
    await fireEvent.press(screen.getByTestId('pr-post'));
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});

describe('Profile points history', () => {
  it('shows the empty state with no ledger lines', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByTestId('points-history')).toHaveTextContent('Points history', { exact: false });
    expect(screen.getByTestId('points-history-empty')).toBeTruthy();
    expect(screen.queryByTestId('points-history-row-0')).toBeNull();
    expect(screen.getByTestId('today-date')).toBeTruthy();
  });

  it('lists ledger lines newest first with readable sources and points', async () => {
    setEvents([
      { type: 'quest_set_saved', date: '2026-05-29', questIds: ['water_2l', 'sleep_7h', 'make_bed'] },
      { type: 'quest_completed', date: '2026-05-29', questId: 'water_2l', via: 'tap' },
      workout('w1', '2026-05-29', benchSets(60)),
      workout('w2', '2026-06-01', benchSets(70)),
    ]);
    await render(<ProfileScreen />);
    expect(screen.queryByTestId('points-history-empty')).toBeNull();
    const expected = [
      { source: `PR: ${BENCH}`, points: `+${TUNING.points.pr}`, date: '2026-06-01' },
      { source: 'Workout', points: `+${TUNING.points.workout}`, date: '2026-06-01' },
      { source: 'Workout', points: `+${TUNING.points.workout}`, date: '2026-05-29' },
      { source: 'Quest: Drink 2L water', points: `+${TUNING.points.quest}`, date: '2026-05-29' },
    ];
    expected.forEach((row, i) => {
      expect(screen.getByTestId(`points-history-row-${i}-source`)).toHaveTextContent(row.source);
      expect(screen.getByTestId(`points-history-row-${i}-points`)).toHaveTextContent(row.points);
      expect(screen.getByTestId(`points-history-row-${i}`)).toHaveTextContent(row.date, { exact: false });
    });
    expect(screen.queryByTestId(`points-history-row-${expected.length}`)).toBeNull();
    expect(screen.queryByText(OHP, { exact: false })).toBeNull();
  });

  it('refreshes when events change', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByTestId('points-history-empty')).toBeTruthy();
    await useEventStore.getState().append([workout('w1', '2026-06-01', benchSets(60))]);
    expect(await screen.findByTestId('points-history-row-0-source')).toHaveTextContent('Workout');
    expect(screen.queryByTestId('points-history-empty')).toBeNull();
  });
});
