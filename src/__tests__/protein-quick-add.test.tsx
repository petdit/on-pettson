import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import LogScreen from '@/app/(tabs)/log';
import { ProteinCounter, ProteinQuickAdd } from '@/components/protein-quick-add';
import { PROTEIN_QUICK_ADD_G, PROTEIN_TARGET_G, TUNING } from '@/config/tuning';
import { QUEST_HIT_PROTEIN } from '@/data/quests';
import type { DomainEvent } from '@/domain/types';
import { useEventStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
}));

// The app clock, pinned: 2026-06-01 18:00 local (a Monday).
jest.mock('@/platform/clock', () => ({ now: () => new Date(2026, 5, 1, 18, 0) }));

const TODAY = '2026-06-01';
const withProteinQuest: DomainEvent = {
  type: 'quest_set_saved',
  date: TODAY,
  questIds: ['log_workout', QUEST_HIT_PROTEIN, 'water_2l'],
};

function setEvents(events: DomainEvent[]): void {
  useEventStore.setState({ events, installDate: TODAY, loaded: true });
}

beforeAll(async () => {
  await useEventStore.getState().load();
});

beforeEach(() => {
  setEvents([]);
});

describe('ProteinQuickAdd (presentational)', () => {
  it('shows "X / target g", one button per amount, and calls onAdd with the grams', async () => {
    const onAdd = jest.fn();
    await render(<ProteinQuickAdd totalG={40} targetG={150} amounts={[10, 30]} quest="open" onAdd={onAdd} />);
    expect(screen.getByTestId('protein-progress')).toHaveTextContent('40 / 150 g');
    await fireEvent.press(screen.getByTestId('protein-add-30'));
    expect(onAdd).toHaveBeenCalledWith(30);
    expect(screen.getByTestId('protein-quest-status')).toHaveTextContent('Hit protein: not yet');
  });

  it('no quest line when "hit protein" is not in today\'s set; a done line with the points when it is done', async () => {
    const { rerender } = await render(
      <ProteinQuickAdd totalG={0} targetG={150} amounts={[10]} quest="none" onAdd={jest.fn()} />,
    );
    expect(screen.queryByTestId('protein-quest-status')).toBeNull();
    await rerender(<ProteinQuickAdd totalG={160} targetG={150} amounts={[10]} quest="done" onAdd={jest.fn()} />);
    expect(screen.getByTestId('protein-quest-status')).toHaveTextContent(
      `Hit protein: done +${TUNING.points.quest}`,
    );
  });
});

describe('ProteinCounter (app stores)', () => {
  it('uses the tuning amounts and target', async () => {
    await render(<ProteinCounter />);
    for (const g of PROTEIN_QUICK_ADD_G) expect(screen.getByTestId(`protein-add-${g}`)).toBeTruthy();
    expect(screen.getByTestId('protein-progress')).toHaveTextContent(`0 / ${PROTEIN_TARGET_G} g`);
  });

  it('taps save events; the quest completes only once the target is reached', async () => {
    setEvents([withProteinQuest]);
    await render(<ProteinCounter />);
    const step = Math.max(...PROTEIN_QUICK_ADD_G);
    const taps = Math.ceil(PROTEIN_TARGET_G / step);

    await fireEvent.press(screen.getByTestId(`protein-add-${step}`));
    await waitFor(() => expect(screen.getByTestId('protein-progress')).toHaveTextContent(`${step} / ${PROTEIN_TARGET_G} g`));
    expect(screen.getByTestId('protein-quest-status')).toHaveTextContent('Hit protein: not yet');

    for (let i = 1; i < taps; i++) {
      await fireEvent.press(screen.getByTestId(`protein-add-${step}`));
    }
    await waitFor(() =>
      expect(screen.getByTestId('protein-progress')).toHaveTextContent(`${taps * step} / ${PROTEIN_TARGET_G} g`),
    );
    expect(screen.getByTestId('protein-quest-status')).toHaveTextContent(`Hit protein: done +${TUNING.points.quest}`);

    const events = useEventStore.getState().events;
    expect(events.filter((e) => e.type === 'protein_added')).toHaveLength(taps);
    expect(events.filter((e) => e.type === 'protein_target_reached')).toEqual([
      { type: 'protein_target_reached', date: TODAY },
    ]);
  });
});

describe('Log tab', () => {
  it('shows the protein counter', async () => {
    await render(<LogScreen />);
    expect(screen.getByTestId('protein-quick-add')).toBeTruthy();
  });
});
