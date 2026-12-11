import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import LogScreen from '@/app/(tabs)/log';
import SummaryScreen from '@/app/summary';
import WorkoutScreen from '@/app/workout';
import { REST_TIMER_DEFAULT_SECONDS } from '@/config/tuning';
import { exerciseById } from '@/data/exercises';
import { TEMPLATES } from '@/data/templates';
import type { DomainEvent, WorkoutFinishedEvent } from '@/domain/types';
import { useEventStore, useWorkoutStore } from '@/state/log-store';

// Official in-memory mock shipped with async-storage v2.x (jest.mock factories cannot use ES imports).
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, replace: mockReplace, dismissTo: mockDismissTo, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

const PPL = TEMPLATES.find((t) => t.id === 'ppl')!;
const PUSH = PPL.days.find((d) => d.id === 'push')!;
const nameOf = (exerciseId: string) => exerciseById(exerciseId)!.name;

function pastWorkout(over: Partial<WorkoutFinishedEvent> = {}): WorkoutFinishedEvent {
  return {
    type: 'workout_finished',
    date: '2026-05-29',
    id: 'past-1',
    name: 'Push',
    startedAt: new Date(2026, 4, 29, 17, 0).toISOString(),
    finishedAt: new Date(2026, 4, 29, 18, 0).toISOString(),
    templateId: 'ppl',
    templateDayId: 'push',
    sets: [
      { exerciseId: 'bench_press', weightKg: 60, reps: 8 },
      { exerciseId: 'bench_press', weightKg: 62.5, reps: 6 },
      { exerciseId: 'overhead_press', weightKg: 40, reps: 5 },
    ],
    ...over,
  };
}

function setEvents(events: DomainEvent[]): void {
  useEventStore.setState({ events, installDate: '2026-05-01', loaded: true });
}

beforeAll(async () => {
  // Load the (empty) stored log once, so later setState'd events are never overwritten by a load.
  await useEventStore.getState().load();
});

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mockDismissTo.mockClear();
  mockParams = {};
  setEvents([]);
  useWorkoutStore.setState({ active: null, rest: null, hydrated: true, lastFinishedId: null });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Log home', () => {
  it('keeps the Log heading', async () => {
    await render(<LogScreen />);
    expect(screen.getByTestId('screen-title-log')).toHaveTextContent('Log');
  });

  it('shows the 3 starter templates', async () => {
    await render(<LogScreen />);
    expect(TEMPLATES).toHaveLength(3);
    for (const t of TEMPLATES) {
      expect(screen.getByTestId(`template-${t.id}`)).toHaveTextContent(t.name, { exact: false });
    }
  });

  it('starting PPL Push opens the active workout with its exercises', async () => {
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('template-ppl'));
    for (const d of PPL.days) {
      expect(screen.getByTestId(`template-day-ppl-${d.id}`)).toHaveTextContent(d.name, { exact: false });
    }
    await fireEvent.press(screen.getByTestId('template-day-ppl-push'));

    expect(mockPush).toHaveBeenCalledWith('/workout');
    const active = useWorkoutStore.getState().active!;
    expect(active.name).toBe('Push');
    expect(active.exercises.map((e) => e.exerciseId)).toEqual(PUSH.exercises.map((e) => e.exerciseId));

    await screen.unmount();
    await render(<WorkoutScreen />);
    expect(screen.getByTestId('screen-title-workout')).toHaveTextContent('Push');
    PUSH.exercises.forEach((ex, i) => {
      expect(screen.getByTestId(`exercise-${i}-name`)).toHaveTextContent(nameOf(ex.exerciseId));
      for (let s = 0; s < ex.sets; s++) {
        expect(screen.getByTestId(`set-${i}-${s}-weight`)).toBeTruthy();
        expect(screen.getByTestId(`set-${i}-${s}-reps`)).toBeTruthy();
        expect(screen.getByTestId(`set-${i}-${s}-complete`)).toBeTruthy();
      }
    });
  });

  it('start empty opens an empty workout', async () => {
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('start-empty'));
    expect(useWorkoutStore.getState().active?.exercises).toEqual([]);
    expect(mockPush).toHaveBeenCalledWith('/workout');
  });

  it('repeat last starts the last workout pre-filled', async () => {
    setEvents([pastWorkout()]);
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('repeat-last'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/workout'));
    const active = useWorkoutStore.getState().active!;
    expect(active.exercises.map((e) => e.exerciseId)).toEqual(['bench_press', 'overhead_press']);
    expect(active.exercises[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
      [60, 8],
      [62.5, 6],
    ]);
  });

  it('repeat last is disabled with no finished workout', async () => {
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('repeat-last'));
    expect(useWorkoutStore.getState().active).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('lists recent workouts, newest first', async () => {
    setEvents([pastWorkout({ id: 'a', name: 'Pull', date: '2026-05-27' }), pastWorkout({ id: 'b', name: 'Push' })]);
    await render(<LogScreen />);
    expect(screen.getByTestId('recent-workout-0')).toHaveTextContent(/Push/);
    expect(screen.getByTestId('recent-workout-1')).toHaveTextContent(/Pull/);
  });

  it('shows an empty-state line with no recent workouts', async () => {
    await render(<LogScreen />);
    expect(screen.getByTestId('recent-empty')).toBeTruthy();
  });

  it('offers resume instead of the start buttons while a workout is in progress', async () => {
    useWorkoutStore.getState().startFromTemplate('ppl', 'push');
    const id = useWorkoutStore.getState().active!.id;
    await render(<LogScreen />);
    expect(screen.queryByTestId('template-ppl')).toBeNull();
    expect(screen.queryByTestId('start-empty')).toBeNull();
    await fireEvent.press(screen.getByTestId('resume-workout'));
    expect(mockPush).toHaveBeenCalledWith('/workout');
    expect(useWorkoutStore.getState().active?.id).toBe(id);
  });

  it('discarding the in-progress workout needs a second tap', async () => {
    useWorkoutStore.getState().startEmpty();
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('discard-workout'));
    expect(useWorkoutStore.getState().active).not.toBeNull();
    await fireEvent.press(screen.getByTestId('discard-confirm'));
    expect(useWorkoutStore.getState().active).toBeNull();
    expect(screen.getByTestId('template-ppl')).toBeTruthy();
  });

  it('never hardcodes "bro"', async () => {
    setEvents([pastWorkout()]);
    await render(<LogScreen />);
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});

describe('Active workout', () => {
  const start = () => useWorkoutStore.getState().startFromTemplate('ppl', 'push');

  it('typing weight and reps edits the set', async () => {
    start();
    await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '62.5');
    await fireEvent.changeText(screen.getByTestId('set-0-0-reps'), '5');
    const set = useWorkoutStore.getState().active!.exercises[0].sets[0];
    expect(set.weightKg).toBe(62.5);
    expect(set.reps).toBe(5);
    expect(screen.getByTestId('set-0-0-weight').props.value).toBe('62.5');
  });

  it('completing a set shows the rest overlay and skip hides it', async () => {
    start();
    await render(<WorkoutScreen />);
    expect(screen.queryByTestId('rest-overlay')).toBeNull();
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    expect(useWorkoutStore.getState().active!.exercises[0].sets[0].completed).toBe(true);
    expect(screen.getByTestId('rest-overlay')).toBeTruthy();
    expect(screen.getByTestId('rest-remaining')).toHaveTextContent('1:30');
    await fireEvent.press(screen.getByTestId('rest-skip'));
    expect(screen.queryByTestId('rest-overlay')).toBeNull();
    expect(useWorkoutStore.getState().rest).toBeNull();
  });

  it('the rest timer counts down on the clock and closes itself at zero', async () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 1, 18, 0, 0) });
    start();
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('rest-remaining')).toHaveTextContent('1:00');
    await act(async () => {
      jest.advanceTimersByTime((REST_TIMER_DEFAULT_SECONDS - 30) * 1000 + 500);
    });
    expect(screen.queryByTestId('rest-overlay')).toBeNull();
  });

  it('tapping a completed set un-completes it without a new rest timer', async () => {
    start();
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    await fireEvent.press(screen.getByTestId('rest-skip'));
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    expect(useWorkoutStore.getState().active!.exercises[0].sets[0].completed).toBe(false);
    expect(screen.queryByTestId('rest-overlay')).toBeNull();
  });

  it("shows the last session's numbers beside each set when history exists", async () => {
    setEvents([pastWorkout()]);
    start();
    await render(<WorkoutScreen />);
    // bench_press is exercise 0, overhead_press exercise 1 in PPL Push.
    expect(screen.getByTestId('set-0-0-last')).toHaveTextContent('60 kg x 8');
    expect(screen.getByTestId('set-0-1-last')).toHaveTextContent('62.5 kg x 6');
    expect(screen.getByTestId('set-0-2-last')).toHaveTextContent('-'); // only 2 sets last time
    expect(screen.getByTestId('set-1-0-last')).toHaveTextContent('40 kg x 5');
    expect(screen.getByTestId('set-2-0-last')).toHaveTextContent('-'); // never logged
  });

  it('shows no numbers beside sets without history', async () => {
    start();
    await render(<WorkoutScreen />);
    PUSH.exercises.forEach((_, i) => {
      expect(screen.getByTestId(`set-${i}-0-last`)).toHaveTextContent('-');
    });
    expect(screen.queryByText(/\d+ x \d+/)).toBeNull();
  });

  it('add set appends a row', async () => {
    start();
    await render(<WorkoutScreen />);
    expect(screen.queryByTestId('set-0-3-weight')).toBeNull();
    await fireEvent.press(screen.getByTestId('exercise-0-add-set'));
    expect(screen.getByTestId('set-0-3-weight')).toBeTruthy();
  });

  it('add exercise picks from the library with a search filter', async () => {
    useWorkoutStore.getState().startEmpty();
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('add-exercise'));
    await fireEvent.changeText(screen.getByTestId('exercise-search'), 'squat');
    expect(screen.getByTestId('exercise-option-back_squat')).toBeTruthy();
    expect(screen.queryByTestId('exercise-option-bench_press')).toBeNull();
    await fireEvent.press(screen.getByTestId('exercise-option-back_squat'));
    expect(screen.getByTestId('exercise-0-name')).toHaveTextContent('Back Squat');
    expect(screen.queryByTestId('exercise-search')).toBeNull();
    expect(useWorkoutStore.getState().active!.exercises.map((e) => e.exerciseId)).toEqual(['back_squat']);
  });

  it('finish calls the store and navigates to the summary', async () => {
    start();
    const finish = jest.spyOn(useWorkoutStore.getState(), 'finish');
    await render(<WorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId('set-0-0-weight'), '60');
    await fireEvent.changeText(screen.getByTestId('set-0-0-reps'), '5');
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    await fireEvent.press(screen.getByTestId('rest-skip'));
    const id = useWorkoutStore.getState().active!.id;
    await fireEvent.press(screen.getByTestId('finish-workout'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/summary', params: { id } }));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(useWorkoutStore.getState().active).toBeNull();
    const saved = useEventStore.getState().events.filter((e) => e.type === 'workout_finished');
    expect(saved).toHaveLength(1);
    expect((saved[0] as WorkoutFinishedEvent).sets).toEqual([{ exerciseId: 'bench_press', weightKg: 60, reps: 5 }]);
    finish.mockRestore();
  });

  it('finish with no completed set stays put and says why', async () => {
    start();
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('finish-workout'));
    await waitFor(() => expect(screen.getByTestId('finish-error')).toBeTruthy());
    expect(mockReplace).not.toHaveBeenCalled();
    expect(useWorkoutStore.getState().active).not.toBeNull();
  });

  it('with no workout in progress, points back to the Log', async () => {
    await render(<WorkoutScreen />);
    expect(screen.getByTestId('workout-none')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('workout-go-log'));
    expect(mockDismissTo).toHaveBeenCalledWith('/log');
  });

  it('never hardcodes "bro"', async () => {
    setEvents([pastWorkout()]);
    start();
    await render(<WorkoutScreen />);
    await fireEvent.press(screen.getByTestId('set-0-0-complete'));
    expect(screen.queryByText(/\bbro\b/i)).toBeNull(); // rest overlay copy
    await fireEvent.press(screen.getByTestId('rest-skip'));
    await fireEvent.press(screen.getByTestId('add-exercise'));
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});

describe('Summary route (stub, chunk 4 fills it)', () => {
  it('shows the finished workout id from the route', async () => {
    mockParams = { id: 'w-123' };
    await render(<SummaryScreen />);
    expect(screen.getByTestId('screen-title-summary')).toHaveTextContent('Workout done');
    expect(screen.getByTestId('summary-workout-id')).toHaveTextContent('w-123');
    await fireEvent.press(screen.getByTestId('summary-back'));
    expect(mockDismissTo).toHaveBeenCalledWith('/log');
  });
});
