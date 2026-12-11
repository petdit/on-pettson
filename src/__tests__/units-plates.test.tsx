import { fireEvent, render, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import LogScreen from '@/app/(tabs)/log';
import SummaryScreen from '@/app/summary';
import WorkoutScreen from '@/app/workout';
import { formatSet, formatWeightLabel } from '@/components/log-format';
import { PlateCalculator } from '@/components/plate-calculator';
import { PLATE_CALC_MAX } from '@/config/tuning';
import type { DomainEvent, WorkoutFinishedEvent } from '@/domain/types';
import { LB_PER_KG } from '@/domain/units';
import { useSettingsStore } from '@/state/app-settings';
import { useEventStore, useWorkoutStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

/** A 100 kg x 5 bench session on Monday (the M3 Done-when number: 220.5 lb). */
function benchWorkout(): WorkoutFinishedEvent {
  return {
    type: 'workout_finished',
    date: '2026-06-01',
    id: 'w100',
    name: 'Push',
    startedAt: '2026-06-01T16:00:00.000Z',
    finishedAt: '2026-06-01T16:45:00.000Z',
    templateId: 'ppl',
    templateDayId: 'push',
    sets: [{ exerciseId: 'bench_press', weightKg: 100, reps: 5 }],
  };
}

function setEvents(events: DomainEvent[]): void {
  useEventStore.setState({ events, installDate: '2026-05-01', loaded: true });
}

beforeAll(async () => {
  await useEventStore.getState().load();
});

beforeEach(() => {
  mockParams = {};
  setEvents([]);
  useWorkoutStore.setState({ active: null, rest: null, hydrated: true, lastFinishedId: null });
  useSettingsStore.setState({ units: 'kg', hydrated: true });
});

describe('log-format with units', () => {
  it('labels weights with the unit', () => {
    expect(formatWeightLabel(100, 'kg')).toBe('100 kg');
    expect(formatWeightLabel(100, 'lb')).toBe('220.5 lb');
    expect(formatWeightLabel(61.25, 'kg')).toBe('61.25 kg');
  });

  it('formats a set as "<weight> <unit> x <reps>"', () => {
    expect(formatSet(60, 8, 'kg')).toBe('60 kg x 8');
    expect(formatSet(100, 5, 'lb')).toBe('220.5 lb x 5');
  });
});

describe('Profile units toggle', () => {
  it('switches kg -> lb -> kg and marks the selected unit', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByTestId('units-toggle-kg').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('units-toggle-lb').props.accessibilityState).toMatchObject({ selected: false });

    await fireEvent.press(screen.getByTestId('units-toggle-lb'));
    expect(useSettingsStore.getState().units).toBe('lb');
    expect(screen.getByTestId('units-toggle-lb').props.accessibilityState).toMatchObject({ selected: true });

    await fireEvent.press(screen.getByTestId('units-toggle-kg'));
    expect(useSettingsStore.getState().units).toBe('kg');
  });
});

describe('Active workout in lb', () => {
  const start = () => useWorkoutStore.getState().startFromTemplate('ppl', 'push');

  it("shows last session's 100 kg set as 220.5 lb", async () => {
    setEvents([benchWorkout()]);
    useSettingsStore.setState({ units: 'lb' });
    start();
    await render(<WorkoutScreen />);
    expect(screen.getByTestId('set-0-0-last')).toHaveTextContent('220.5 lb x 5');
    expect(screen.getByTestId('set-0-0-weight').props.placeholder).toBe('220.5');
    expect(screen.getByTestId('exercise-0-unit')).toHaveTextContent('lb');
  });

  it('keeps kg display when the unit is kg', async () => {
    setEvents([benchWorkout()]);
    start();
    await render(<WorkoutScreen />);
    expect(screen.getByTestId('set-0-0-last')).toHaveTextContent('100 kg x 5');
    expect(screen.getByTestId('exercise-0-unit')).toHaveTextContent('kg');
  });

  it('stores an lb entry in kg', async () => {
    useSettingsStore.setState({ units: 'lb' });
    start();
    await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '225');
    const set = useWorkoutStore.getState().active!.exercises[0].sets[0];
    expect(set.weightKg).toBeCloseTo(225 / LB_PER_KG, 10);
    expect(screen.getByTestId('set-0-0-weight').props.value).toBe('225');
  });

  it('ignores a negative weight entry', async () => {
    start();
    await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '60');
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '-5');
    expect(useWorkoutStore.getState().active!.exercises[0].sets[0].weightKg).toBe(60);
  });

  it('re-shows a typed kg weight in lb after switching units', async () => {
    start();
    const view = await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '100');
    await view.unmount();
    useSettingsStore.setState({ units: 'lb' });
    await render(<WorkoutScreen />);
    expect(screen.getByTestId('set-0-0-weight').props.value).toBe('220.5');
    expect(useWorkoutStore.getState().active!.exercises[0].sets[0].weightKg).toBe(100);
  });
});

describe('Summary and Log home in lb', () => {
  it('shows volume and the PR set in lb', async () => {
    const first = { ...benchWorkout(), id: 'w1', date: '2026-05-29', sets: [{ exerciseId: 'bench_press', weightKg: 90, reps: 5 }] };
    setEvents([first, benchWorkout()]);
    useSettingsStore.setState({ units: 'lb' });
    mockParams = { id: 'w100' };
    await render(<SummaryScreen />);
    expect(screen.getByTestId('summary-volume')).toHaveTextContent('1102.3 lb'); // 500 kg
    expect(screen.getByTestId('summary-pr-bench_press')).toHaveTextContent(/New best: 220\.5 lb x 5 \(est\. 1RM 257\.2 lb\)/);
  });

  it('shows recent workout volume in lb', async () => {
    setEvents([benchWorkout()]);
    useSettingsStore.setState({ units: 'lb' });
    await render(<LogScreen />);
    expect(screen.getByTestId('recent-workout-0')).toHaveTextContent(/1102\.3 lb/);
  });
});

describe('Plate calculator view', () => {
  const show = (weightKg: number | null, unit: 'kg' | 'lb') =>
    render(<PlateCalculator weightKg={weightKg} unit={unit} onClose={jest.fn()} />);

  it('lists per-side plates for an exact kg weight', async () => {
    await show(100, 'kg');
    expect(screen.getByTestId('plates-target')).toHaveTextContent('Plates for 100 kg');
    expect(screen.getByTestId('plates-per-side')).toHaveTextContent('Per side: 25 + 15');
    expect(screen.getByTestId('plates-bar')).toHaveTextContent('Bar: 20 kg');
    expect(screen.queryByTestId('plates-message')).toBeNull();
  });

  it('lists per-side plates in lb (stored kg converted first)', async () => {
    await show(225 / LB_PER_KG, 'lb');
    expect(screen.getByTestId('plates-target')).toHaveTextContent('Plates for 225 lb');
    expect(screen.getByTestId('plates-per-side')).toHaveTextContent('Per side: 45 + 45');
    expect(screen.getByTestId('plates-bar')).toHaveTextContent('Bar: 45 lb');
  });

  it('says just the bar when the weight is the bar', async () => {
    await show(20, 'kg');
    expect(screen.getByTestId('plates-per-side')).toHaveTextContent('Per side: nothing, just the bar');
  });

  it('gives the nearest loadable weight when the target is not reachable', async () => {
    await show(101, 'kg');
    expect(screen.getByTestId('plates-message')).toHaveTextContent(/101 kg can't be loaded.*Nearest: 100 kg/);
    expect(screen.getByTestId('plates-per-side')).toHaveTextContent('Per side: 25 + 15');
  });

  it('says below the bar for a weight lighter than the bar', async () => {
    await show(10, 'kg');
    expect(screen.getByTestId('plates-message')).toHaveTextContent(/lighter than the 20 kg bar/);
    expect(screen.queryByTestId('plates-per-side')).toBeNull();
  });

  it('caps absurd weights instead of calculating', async () => {
    await show(PLATE_CALC_MAX.kg + 1, 'kg');
    expect(screen.getByTestId('plates-message')).toHaveTextContent(`Over ${PLATE_CALC_MAX.kg} kg`, { exact: false });
    expect(screen.queryByTestId('plates-per-side')).toBeNull();
  });

  it('asks for a weight when there is none', async () => {
    await show(null, 'kg');
    expect(screen.getByTestId('plates-message')).toHaveTextContent(/Type a weight/);
  });

  it('opens from a set row with that row weight and closes again', async () => {
    useSettingsStore.setState({ units: 'lb' });
    useWorkoutStore.getState().startFromTemplate('ppl', 'push');
    await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '135');
    expect(screen.queryByTestId('plates-panel')).toBeNull();
    await fireEvent.press(screen.getByTestId('set-0-0-plates'));
    expect(screen.getByTestId('plates-per-side')).toHaveTextContent('Per side: 45');
    await fireEvent.press(screen.getByTestId('plates-close'));
    expect(screen.queryByTestId('plates-panel')).toBeNull();
  });

  it("uses last time's weight when the row is still empty", async () => {
    setEvents([benchWorkout()]);
    useWorkoutStore.getState().startFromTemplate('ppl', 'push');
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('set-0-0-plates'));
    expect(screen.getByTestId('plates-target')).toHaveTextContent('Plates for 100 kg');
  });

  it('never says bro', async () => {
    await show(10, 'kg');
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});
