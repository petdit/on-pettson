import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import TodayScreen from '@/app/(tabs)/index';
import CompanionScreen from '@/app/companion';
import { PRCelebration } from '@/components/pr-celebration';
import { TodayView } from '@/components/today-view';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { COMPANION_NAME_MAX_LENGTH } from '@/config/tuning';
import type { CompanionPick } from '@/domain/companion';
import type { TodayState } from '@/domain/today';
import { useSettingsStore } from '@/state/app-settings';
import { useEventStore, useWorkoutStore } from '@/state/log-store';
import { repository } from '@/storage/async-storage-repository';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), dismissTo: mockDismissTo, back: jest.fn() }),
}));

// 2026-06-01 18:00 local, a Monday (a default training day).
jest.mock('@/platform/clock', () => ({ now: () => new Date(2026, 5, 1, 18, 0) }));

const TODAY = '2026-06-01';

const STATE: TodayState = {
  date: TODAY,
  balance: 0,
  streak: 0,
  nextMilestone: { days: 7, points: 50, daysLeft: 7 },
  freezes: 0,
  maxFreezes: 2,
  quests: [{ id: 'water_2l', title: 'Drink 2L water', done: true, auto: false }],
  questsDone: 1,
  allDone: true,
  allDoneBonus: { points: 25, paid: true },
  sideMission: null,
  companion: { level: 1, maxLevel: 4, decay: 'shrinking', missedInRow: 2 },
};

/** Every text and accessibility label in the tree, skipping subtrees whose testID is in `skip`. */
function allCopy(skip: readonly string[] = []): string[] {
  type Node = { props: Record<string, unknown>; children: (Node | string)[] | null } | string | null;
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node === null) return;
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    if (skip.includes(node.props.testID as string)) return;
    if (typeof node.props.accessibilityLabel === 'string') out.push(node.props.accessibilityLabel);
    if (typeof node.props.placeholder === 'string') out.push(node.props.placeholder);
    for (const c of node.children ?? []) walk(c);
  };
  walk(screen.toJSON() as unknown as Node);
  return out;
}

const BRO = /\bbro\b/i;

beforeAll(async () => {
  await useEventStore.getState().load();
  await useWorkoutStore.getState().hydrate();
});

beforeEach(async () => {
  mockPush.mockClear();
  mockDismissTo.mockClear();
  useEventStore.setState({ events: [], installDate: TODAY, loaded: true });
  useWorkoutStore.setState({ active: null, rest: null });
  useSettingsStore.setState({ companionPick: 'neutral', companionName: '', hydrated: true });
  await repository.removeItem(STORAGE_KEYS.companionPick);
  await repository.removeItem(STORAGE_KEYS.companionName);
});

describe('shared copy is never bro-locked', () => {
  it.each<CompanionPick>(['sis', 'neutral'])('pick %s: no "bro" on Today (decay + celebration) or the PR moment', async (pick) => {
    await render(
      <TodayView state={STATE} identity={{ pick, name: '' }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('today-celebration')).toBeTruthy();
    const today = allCopy();
    expect(today.length).toBeGreaterThan(5);
    expect(today.filter((t) => BRO.test(t))).toEqual([]);

    await render(<PRCelebration count={1} level={2} identity={{ pick, name: '' }} />);
    expect(allCopy().filter((t) => BRO.test(t))).toEqual([]);
  });

  it.each<CompanionPick>(['sis', 'neutral'])('pick %s: no "bro" on the companion page outside the Bro option', async (pick) => {
    useSettingsStore.setState({ companionPick: pick, companionName: '' });
    await render(<CompanionScreen />);
    const copy = allCopy(['companion-pick-bro']);
    expect(copy.length).toBeGreaterThan(5);
    expect(copy.filter((t) => BRO.test(t))).toEqual([]);
  });

  it('the copy does follow the pick: bro says "bro", sis says "sis", a name replaces both', async () => {
    await render(
      <TodayView state={STATE} identity={{ pick: 'bro', name: '' }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/your bro/i);
    expect(screen.getByTestId('today-celebration')).toHaveTextContent(/your bro is flexing/i);

    await render(
      <TodayView state={STATE} identity={{ pick: 'sis', name: '' }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/your sis/i);

    await render(
      <TodayView state={STATE} identity={{ pick: 'bro', name: 'Big Ron' }} onQuestPress={jest.fn()} onStartWorkout={jest.fn()} />,
    );
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/Big Ron/);
    expect(screen.getByTestId('today-celebration')).toHaveTextContent(/Big Ron is flexing/);
    expect(allCopy().filter((t) => BRO.test(t))).toEqual([]);
  });
});

describe('Today panel opens the companion page', () => {
  it('tapping the companion panel pushes /companion', async () => {
    await render(<TodayScreen />);
    expect(screen.getByTestId('companion-panel')).toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(screen.getByTestId('companion-panel'));
    expect(mockPush).toHaveBeenCalledWith('/companion');
  });

  it('the Today panel uses the saved name', async () => {
    useSettingsStore.setState({ companionPick: 'sis', companionName: 'Gains Goblin' });
    await render(<TodayScreen />);
    expect(screen.getByTestId('companion-status')).toHaveTextContent(/Gains Goblin/);
  });
});

describe('Companion page', () => {
  it('shows the name (or "your <noun>" before one), swole level and decay state', async () => {
    await render(<CompanionScreen />);
    expect(screen.getByTestId('companion-name')).toHaveTextContent(/^Your buddy$/);
    expect(screen.getByTestId('companion-swole-level')).toHaveTextContent('Swole level 1 of 5');
    expect(screen.getByTestId('companion-decay')).toHaveTextContent(/grows with every day you show up/i);
    expect(screen.getByTestId('companion-idle')).toBeTruthy();
    expect(screen.getByTestId('companion-pick-neutral').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('companion-pick-bro').props.accessibilityState).toMatchObject({ selected: false });
  });

  it('decay state after missed training days, with no freeze', async () => {
    // Installed the Monday before; Mon/Wed/Fri missed, nothing logged.
    useEventStore.setState({ events: [], installDate: '2026-05-25', loaded: true });
    await render(<CompanionScreen />);
    expect(screen.getByTestId('companion-decay')).toHaveTextContent(/shrank a little.*we go again/i);
  });

  it('pick Sis + a name, save: stored in the settings store and the repository, page shows it', async () => {
    await render(<CompanionScreen />);
    await fireEvent.press(screen.getByTestId('companion-pick-sis'));
    expect(screen.getByTestId('companion-pick-sis').props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.changeText(screen.getByTestId('companion-name-input'), '  Gains Goblin ');
    await fireEvent.press(screen.getByTestId('companion-save'));
    await waitFor(() => expect(useSettingsStore.getState().companionName).toBe('Gains Goblin'));
    expect(useSettingsStore.getState().companionPick).toBe('sis');
    expect(await repository.getItem(STORAGE_KEYS.companionPick)).toBe('sis');
    expect(await repository.getItem(STORAGE_KEYS.companionName)).toBe('Gains Goblin');
    await waitFor(() => expect(screen.getByTestId('companion-name')).toHaveTextContent(/^Gains Goblin$/));
    expect(screen.getByTestId('companion-saved')).toBeTruthy();
  });

  it('the name input is capped at the limit; an over-long name is refused with a message', async () => {
    await render(<CompanionScreen />);
    expect(screen.getByTestId('companion-name-input')).toHaveProp('maxLength', COMPANION_NAME_MAX_LENGTH);
    await fireEvent.changeText(screen.getByTestId('companion-name-input'), 'x'.repeat(COMPANION_NAME_MAX_LENGTH + 1));
    await fireEvent.press(screen.getByTestId('companion-save'));
    expect(screen.getByTestId('companion-name-error')).toHaveTextContent(new RegExp(`\\b${COMPANION_NAME_MAX_LENGTH} characters`));
    expect(useSettingsStore.getState().companionName).toBe('');
    expect(await repository.getItem(STORAGE_KEYS.companionName)).toBeNull();
  });

  it('shows the saved pick and name when opened', async () => {
    useSettingsStore.setState({ companionPick: 'bro', companionName: 'Big Ron' });
    await render(<CompanionScreen />);
    expect(screen.getByTestId('companion-name')).toHaveTextContent(/^Big Ron$/);
    expect(screen.getByTestId('companion-name-input')).toHaveProp('value', 'Big Ron');
    expect(screen.getByTestId('companion-pick-bro').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('back returns to Today', async () => {
    await render(<CompanionScreen />);
    await fireEvent.press(screen.getByTestId('companion-back'));
    expect(mockDismissTo).toHaveBeenCalledWith('/');
  });
});
