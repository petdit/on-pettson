import { fireEvent, render, screen } from '@testing-library/react-native';

import HistoryScreen from '@/app/history';
import type { DomainEvent, WorkoutFinishedEvent, WorkoutSet } from '@/domain/types';
import { useSettingsStore } from '@/state/app-settings';
import { useEventStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
}));

// The app clock: Wednesday 2026-06-03, 18:00 local.
jest.mock('@/platform/clock', () => ({ now: () => new Date(2026, 5, 3, 18, 0) }));

const set = (exerciseId: string, weightKg: number, reps: number): WorkoutSet => ({ exerciseId, weightKg, reps });
const workout = (id: string, date: string, name: string, sets: WorkoutSet[]): WorkoutFinishedEvent => ({
  type: 'workout_finished',
  date,
  id,
  name,
  sets,
});

function setEvents(events: DomainEvent[]): void {
  useEventStore.setState({ events, installDate: '2026-05-01', loaded: true });
}

beforeAll(async () => {
  await useEventStore.getState().load();
});

beforeEach(() => {
  setEvents([
    workout('w1', '2026-06-01', 'Push', [set('bench_press', 100, 5), set('overhead_press', 50, 8)]),
    workout('w2', '2026-06-03', 'Push', [set('bench_press', 100, 6)]),
    workout('w3', '2026-05-20', 'Legs', [set('back_squat', 120, 5)]),
  ]);
  useSettingsStore.setState({ units: 'kg', hydrated: true });
});

describe('History screen', () => {
  it('shows the clock month with workout days marked, and navigates months', async () => {
    await render(<HistoryScreen />);
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('June 2026');
    expect(screen.getByTestId('calendar-mark-2026-06-01')).toBeTruthy();
    expect(screen.getByTestId('calendar-mark-2026-06-03')).toBeTruthy();
    expect(screen.queryByTestId('calendar-mark-2026-06-02')).toBeNull();
    expect(screen.queryByTestId('calendar-mark-2026-05-20')).toBeNull();

    await fireEvent.press(screen.getByTestId('calendar-prev'));
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('May 2026');
    expect(screen.getByTestId('calendar-mark-2026-05-20')).toBeTruthy();
    expect(screen.queryByTestId('calendar-mark-2026-06-01')).toBeNull();
  });

  it('tapping a day lists its workouts and sets in the unit setting', async () => {
    useSettingsStore.setState({ units: 'lb' });
    await render(<HistoryScreen />);
    await fireEvent.press(screen.getByTestId('calendar-day-2026-06-01'));
    expect(screen.getByTestId('history-day-date')).toHaveTextContent('2026-06-01');
    expect(screen.getByTestId('history-day-set-0-0')).toHaveTextContent('Bench Press: 220.5 lb x 5');
    expect(screen.getByTestId('history-day-set-0-1')).toHaveTextContent('Overhead Press: 110.2 lb x 8');

    await fireEvent.press(screen.getByTestId('calendar-day-2026-06-02'));
    expect(screen.getByTestId('history-day-empty')).toBeTruthy();
  });

  it('graphs one point per session of the picked exercise', async () => {
    await render(<HistoryScreen />);
    await fireEvent.press(screen.getByTestId('graph-exercise-bench_press'));
    expect(screen.getAllByTestId(/^graph-point-\d+$/)).toHaveLength(2);
    expect(screen.getByTestId('graph-latest')).toHaveTextContent('120 kg');
    await fireEvent.press(screen.getByTestId('graph-exercise-back_squat'));
    expect(screen.getAllByTestId(/^graph-point-\d+$/)).toHaveLength(1);
  });

  it('lists PRs newest first (first session is a baseline)', async () => {
    await render(<HistoryScreen />);
    expect(screen.getAllByTestId(/^pr-row-\d+$/)).toHaveLength(1);
    expect(screen.getByTestId('pr-row-0')).toHaveTextContent(/2026-06-03.*Bench Press.*100 kg x 6/);
  });

  it('says so when nothing is logged', async () => {
    setEvents([]);
    await render(<HistoryScreen />);
    expect(screen.getByTestId('graph-empty')).toBeTruthy();
    expect(screen.getByTestId('prs-empty')).toBeTruthy();
    expect(screen.queryAllByTestId(/^calendar-mark-/)).toHaveLength(0);
  });
});
