import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import TodayScreen from '@/app/(tabs)/index';
import { TodayView } from '@/components/today-view';
import { DEFAULT_TRAINING_DAYS, TUNING } from '@/config/tuning';
import type { TodayState } from '@/domain/today';
import type { DomainEvent } from '@/domain/types';
import { selectPointsHistory } from '@/state/log-selectors';
import { useEventStore, useWorkoutStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
}));

// The app clock, pinned: 2026-06-01 18:00 local (a Monday, a default training day).
jest.mock('@/platform/clock', () => ({ now: () => new Date(2026, 5, 1, 18, 0) }));

const TODAY = '2026-06-01';

const BASE: TodayState = {
  date: TODAY,
  balance: 135,
  streak: 28,
  nextMilestone: { days: 30, points: 150, daysLeft: 2 },
  freezes: 1,
  maxFreezes: 2,
  quests: [
    { id: 'log_workout', title: 'Log a workout', done: false, auto: true },
    { id: 'hit_protein', title: 'Hit protein', done: true, auto: true },
    { id: 'water_2l', title: 'Drink 2L water', done: false, auto: false },
    { id: 'make_bed', title: 'Make your bed', done: true, auto: false },
  ],
  questsDone: 2,
  allDone: false,
  allDoneBonus: { points: 25, paid: false },
  sideMission: {
    id: 'log_3_workouts',
    kind: 'workout_days',
    weekStart: TODAY,
    target: 3,
    progress: 1,
    done: false,
    points: 150,
  },
  companion: { level: 2, maxLevel: 4, decay: 'none', missedInRow: 0 },
};

describe('TodayView (presentational)', () => {
  it('shows balance, streak, freezes and a milestone line that names points', async () => {
    await render(<TodayView state={BASE} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />);
    expect(screen.getByTestId('today-balance')).toHaveTextContent('135');
    expect(screen.getByTestId('today-streak')).toHaveTextContent('28');
    expect(screen.getByTestId('today-freezes')).toHaveTextContent('1 / 2');
    expect(screen.getByTestId('today-milestone')).toHaveTextContent('2 days to the 30-day bonus (+150)');
  });

  it('milestone line: singular day, and a line once every milestone is banked', async () => {
    const { rerender } = await render(
      <TodayView
        state={{ ...BASE, nextMilestone: { days: 7, points: 50, daysLeft: 1 } }}
        onQuestPress={jest.fn()}
        onStartWorkout={jest.fn()}
      />,
    );
    expect(screen.getByTestId('today-milestone')).toHaveTextContent('1 day to the 7-day bonus (+50)');
    await rerender(
      <TodayView state={{ ...BASE, nextMilestone: null }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('today-milestone')).toHaveTextContent(/every streak bonus banked/i);
  });

  it('one card per quest; honor quests call onQuestPress, auto and done quests are not buttons', async () => {
    const onQuestPress = jest.fn();
    await render(<TodayView state={BASE} onQuestPress={onQuestPress} onStartWorkout={jest.fn()} />);
    for (const q of BASE.quests) {
      expect(screen.getByTestId(`quest-${q.id}`)).toHaveTextContent(new RegExp(q.title));
    }
    expect(screen.getByTestId('quest-water_2l')).toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(screen.getByTestId('quest-water_2l'));
    expect(onQuestPress).toHaveBeenCalledWith('water_2l');

    expect(screen.getByTestId('quest-log_workout')).not.toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('quest-hit_protein')).not.toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(screen.getByTestId('quest-log_workout'));
    await fireEvent.press(screen.getByTestId('quest-make_bed'));
    expect(onQuestPress).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId('quest-make_bed')).toHaveTextContent(new RegExp(`Done \\+${TUNING.points.quest}$`));
    expect(screen.getByTestId('quest-log_workout')).toHaveTextContent(/finish a workout/i);
  });

  it('bonus line counts quests; no celebration until all are done', async () => {
    await render(<TodayView state={BASE} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />);
    expect(screen.getByTestId('today-bonus')).toHaveTextContent('All done bonus +25: 2 of 4 done');
    expect(screen.queryByTestId('today-celebration')).toBeNull();
  });

  it('all done: the +25 line and the celebration', async () => {
    const done: TodayState = {
      ...BASE,
      quests: BASE.quests.map((q) => ({ ...q, done: true })),
      questsDone: 4,
      allDone: true,
      allDoneBonus: { points: 25, paid: true },
    };
    await render(<TodayView state={done} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />);
    expect(screen.getByTestId('today-bonus')).toHaveTextContent('All done bonus +25 earned');
    expect(screen.getByTestId('today-celebration')).toBeTruthy();
  });

  it('no quests saved yet: a waiting line, no bonus line', async () => {
    await render(
      <TodayView
        state={{ ...BASE, quests: [], questsDone: 0, allDone: false }}
        onQuestPress={jest.fn()}
        onStartWorkout={jest.fn()}
      />,
    );
    expect(screen.getByTestId('today-quests-empty')).toBeTruthy();
    expect(screen.queryByTestId('today-bonus')).toBeNull();
  });

  it('side mission: name, progress text and a progress bar with its value', async () => {
    const { rerender } = await render(
      <TodayView state={BASE} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('side-mission')).toHaveTextContent(/Log 3 workouts/);
    expect(screen.getByTestId('side-mission-progress')).toHaveTextContent('1 / 3');
    expect(screen.getByTestId('side-mission-bar')).toHaveProp('accessibilityValue', { min: 0, max: 3, now: 1 });
    await rerender(
      <TodayView state={{ ...BASE, sideMission: null }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.queryByTestId('side-mission-bar')).toBeNull();
  });

  it('companion panel shows the swole level; the start button calls onStartWorkout', async () => {
    const onStartWorkout = jest.fn();
    await render(<TodayView state={BASE} onQuestPress={jest.fn()} onStartWorkout={onStartWorkout} />);
    expect(screen.getByTestId('companion-panel')).toHaveTextContent(/level 3 of 5/i);
    await fireEvent.press(screen.getByTestId('start-workout'));
    expect(onStartWorkout).toHaveBeenCalledTimes(1);
  });

  it('companion panel: a decay line after a missed day, and after a freeze', async () => {
    const { rerender } = await render(
      <TodayView
        state={{ ...BASE, streak: 0, companion: { level: 1, maxLevel: 4, decay: 'shrinking', missedInRow: 2 } }}
        onQuestPress={jest.fn()}
        onStartWorkout={jest.fn()}
      />,
    );
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/we go again/i);
    await rerender(
      <TodayView
        state={{ ...BASE, companion: { level: 2, maxLevel: 4, decay: 'frozen', missedInRow: 0 } }}
        onQuestPress={jest.fn()}
        onStartWorkout={jest.fn()}
      />,
    );
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/freeze/i);
  });

  it('copy never hardcodes "bro"', async () => {
    await render(<TodayView state={BASE} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />);
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});

describe('TodayScreen (app stores)', () => {
  const set: DomainEvent = {
    type: 'quest_set_saved',
    date: TODAY,
    questIds: ['water_2l', 'make_bed', 'eat_vegetable'],
  };

  const ledgerSum = () =>
    selectPointsHistory(useEventStore.getState(), DEFAULT_TRAINING_DAYS, TUNING).reduce((s, l) => s + l.points, 0);

  beforeAll(async () => {
    await useEventStore.getState().load();
    await useWorkoutStore.getState().hydrate();
  });

  beforeEach(() => {
    mockPush.mockClear();
    useEventStore.setState({ events: [set], installDate: TODAY, loaded: true });
    useWorkoutStore.setState({ active: null, rest: null });
  });

  it('tapping every quest pays each, then the +25 line and the celebration; balance = ledger sum', async () => {
    await render(<TodayScreen />);
    expect(screen.getByTestId('today-balance')).toHaveTextContent('0');
    for (const id of set.type === 'quest_set_saved' ? set.questIds : []) {
      await fireEvent.press(screen.getByTestId(`quest-${id}`));
      await waitFor(() => expect(screen.getByTestId(`quest-${id}`)).toHaveTextContent(/Done/));
    }
    await waitFor(() => expect(screen.getByTestId('today-celebration')).toBeTruthy());
    expect(screen.getByTestId('today-bonus')).toHaveTextContent('All done bonus +25 earned');
    const expected = 3 * TUNING.points.quest + TUNING.points.allQuestsBonus;
    expect(ledgerSum()).toBe(expected);
    expect(screen.getByTestId('today-balance')).toHaveTextContent(String(expected));
  });

  it('Start workout opens a new session and goes to the workout screen', async () => {
    await render(<TodayScreen />);
    await fireEvent.press(screen.getByTestId('start-workout'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/workout'));
    expect(useWorkoutStore.getState().active).not.toBeNull();
  });

  it('Start workout with one in progress resumes it instead of replacing it', async () => {
    useWorkoutStore.getState().startEmpty('Kept');
    const id = useWorkoutStore.getState().active!.id;
    await render(<TodayScreen />);
    expect(screen.getByTestId('start-workout')).toHaveTextContent(/Resume workout/);
    await fireEvent.press(screen.getByTestId('start-workout'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/workout'));
    expect(useWorkoutStore.getState().active!.id).toBe(id);
  });
});
