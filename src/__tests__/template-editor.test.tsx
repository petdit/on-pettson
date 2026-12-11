import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import LogScreen from '@/app/(tabs)/log';
import TemplateEditorScreen from '@/app/template-editor';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { TEMPLATES, type Template } from '@/data/templates';
import { USER_TEMPLATE_DAY_ID } from '@/domain/userTemplates';
import { startTemplates, useTemplateStore } from '@/state/app-templates';
import { useEventStore, useWorkoutStore } from '@/state/log-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), dismissTo: mockDismissTo, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

const exerciseIds = (t: Template) => t.days[0].exercises.map((e) => [e.exerciseId, e.sets]);

async function savedTemplates(): Promise<Template[]> {
  return JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.userTemplates)) ?? '[]');
}

async function createLegs(): Promise<Template> {
  const r = await useTemplateStore.getState().save({
    name: 'Leg day',
    exercises: [
      { exerciseId: 'back_squat', sets: 3 },
      { exerciseId: 'leg_press', sets: 3 },
      { exerciseId: 'lying_leg_curl', sets: 2 },
    ],
  });
  if (!r.ok) throw new Error('setup');
  return r.template;
}

beforeAll(async () => {
  await useEventStore.getState().load();
  await startTemplates();
});

beforeEach(async () => {
  mockPush.mockClear();
  mockDismissTo.mockClear();
  mockParams = {};
  await AsyncStorage.clear();
  useTemplateStore.setState({ templates: [] });
  useEventStore.setState({ events: [], installDate: '2026-05-01', loaded: true });
  useWorkoutStore.setState({ active: null, rest: null, hydrated: true, lastFinishedId: null });
});

describe('template editor: create', () => {
  it('saving an empty template shows both errors and saves nothing', async () => {
    await render(<TemplateEditorScreen />);
    expect(screen.getByTestId('screen-title-template-editor')).toHaveTextContent('New template');
    await fireEvent.press(screen.getByTestId('template-save'));
    expect(screen.getByTestId('template-error-name_empty')).toBeTruthy();
    expect(screen.getByTestId('template-error-no_exercises')).toBeTruthy();
    expect(useTemplateStore.getState().templates).toEqual([]);
    expect(mockDismissTo).not.toHaveBeenCalled();
  });

  it('name + picked exercises + set counts + reorder, then save -> stored and back to Log', async () => {
    await render(<TemplateEditorScreen />);
    await fireEvent.changeText(screen.getByTestId('template-name'), 'Push it');
    await fireEvent.press(screen.getByTestId('template-add-exercise'));
    await fireEvent.press(screen.getByTestId('exercise-option-bench_press'));
    await fireEvent.press(screen.getByTestId('template-add-exercise'));
    await fireEvent.press(screen.getByTestId('exercise-option-overhead_press'));

    expect(screen.getByTestId('template-ex-0-name')).toHaveTextContent('Bench Press');
    expect(screen.getByTestId('template-ex-1-name')).toHaveTextContent('Overhead Press');
    expect(screen.getByTestId('template-ex-0-sets')).toHaveTextContent('3 sets');

    await fireEvent.press(screen.getByTestId('template-ex-0-sets-inc'));
    await fireEvent.press(screen.getByTestId('template-ex-0-sets-inc'));
    expect(screen.getByTestId('template-ex-0-sets')).toHaveTextContent('5 sets');
    await fireEvent.press(screen.getByTestId('template-ex-1-sets-dec'));
    expect(screen.getByTestId('template-ex-1-sets')).toHaveTextContent('2 sets');
    await fireEvent.press(screen.getByTestId('template-ex-1-up'));
    expect(screen.getByTestId('template-ex-0-name')).toHaveTextContent('Overhead Press');

    await fireEvent.press(screen.getByTestId('template-save'));
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/log'));
    const [t] = useTemplateStore.getState().templates;
    expect(t.name).toBe('Push it');
    expect(exerciseIds(t)).toEqual([
      ['overhead_press', 2],
      ['bench_press', 5],
    ]);
    expect(await savedTemplates()).toEqual([t]);
  });

  it('a failed save shows an error, stays open and keeps nothing', async () => {
    const spy = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await render(<TemplateEditorScreen />);
      await fireEvent.changeText(screen.getByTestId('template-name'), 'Push it');
      await fireEvent.press(screen.getByTestId('template-add-exercise'));
      await fireEvent.press(screen.getByTestId('exercise-option-bench_press'));
      await fireEvent.press(screen.getByTestId('template-save'));
      await waitFor(() => expect(screen.getByTestId('template-error-save_failed')).toBeTruthy());
      expect(mockDismissTo).not.toHaveBeenCalled();
      expect(screen.getByTestId('template-name')).toBeTruthy();
      expect(useTemplateStore.getState().templates).toEqual([]);
      expect(await savedTemplates()).toEqual([]);

      // Retrying once storage works saves and leaves.
      await fireEvent.press(screen.getByTestId('template-save'));
      await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/log'));
      expect(useTemplateStore.getState().templates).toHaveLength(1);
      expect(await savedTemplates()).toHaveLength(1);
    } finally {
      spy.mockRestore();
      log.mockRestore();
    }
  });

  it('the first and last rows cannot move past the ends; one set is the floor', async () => {
    await render(<TemplateEditorScreen />);
    await fireEvent.press(screen.getByTestId('template-add-exercise'));
    await fireEvent.press(screen.getByTestId('exercise-option-plank'));
    expect(screen.getByTestId('template-ex-0-up')).toBeDisabled();
    expect(screen.getByTestId('template-ex-0-down')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('template-ex-0-sets-dec'));
    await fireEvent.press(screen.getByTestId('template-ex-0-sets-dec'));
    expect(screen.getByTestId('template-ex-0-sets')).toHaveTextContent('1 set');
    expect(screen.getByTestId('template-ex-0-sets-dec')).toBeDisabled();
  });
});

describe('template editor: edit and copy', () => {
  it('editing a user template: prefilled, rename + remove a row, saved under the same id', async () => {
    const legs = await createLegs();
    mockParams = { id: legs.id };
    await render(<TemplateEditorScreen />);
    expect(screen.getByTestId('screen-title-template-editor')).toHaveTextContent('Edit template');
    expect(screen.getByTestId('template-name')).toHaveProp('value', 'Leg day');
    expect(screen.getByTestId('template-ex-2-name')).toHaveTextContent('Lying Leg Curl');

    await fireEvent.changeText(screen.getByTestId('template-name'), 'Leg day 2');
    await fireEvent.press(screen.getByTestId('template-ex-1-remove'));
    await fireEvent.press(screen.getByTestId('template-save'));
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/log'));

    const list = useTemplateStore.getState().templates;
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(legs.id);
    expect(list[0].name).toBe('Leg day 2');
    expect(exerciseIds(list[0])).toEqual([
      ['back_squat', 3],
      ['lying_leg_curl', 2],
    ]);
  });

  it('an unknown id shows a not-found line instead of the form', async () => {
    mockParams = { id: 'user-gone' };
    await render(<TemplateEditorScreen />);
    expect(screen.getByTestId('template-not-found')).toBeTruthy();
    expect(screen.queryByTestId('template-save')).toBeNull();
  });

  it('copying a built-in day starts a new template from its exercises', async () => {
    mockParams = { fromTemplate: 'ppl', fromDay: 'push' };
    const push = TEMPLATES[0].days[0];
    await render(<TemplateEditorScreen />);
    expect(screen.getByTestId('screen-title-template-editor')).toHaveTextContent('New template');
    expect(screen.getByTestId('template-name')).toHaveProp('value', 'Push (copy)');
    expect(screen.getAllByTestId(/^template-ex-\d+-name$/)).toHaveLength(push.exercises.length);
    await fireEvent.press(screen.getByTestId('template-save'));
    await waitFor(() => expect(useTemplateStore.getState().templates).toHaveLength(1));
    expect(TEMPLATES[0].days[0]).toBe(push); // the built-in itself is untouched
  });
});

describe('Log home: my templates', () => {
  it('shows an empty line and a New template button with no user templates', async () => {
    await render(<LogScreen />);
    expect(screen.getByTestId('my-templates-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('new-template'));
    expect(mockPush).toHaveBeenCalledWith('/template-editor');
  });

  it('lists user templates beside the built-ins; tapping one starts it', async () => {
    const legs = await createLegs();
    await render(<LogScreen />);
    for (const t of TEMPLATES) expect(screen.getByTestId(`template-${t.id}`)).toBeTruthy();
    expect(screen.getByTestId('my-template-0')).toHaveTextContent('Leg day', { exact: false });
    expect(screen.getByTestId('my-template-0')).toHaveTextContent('3 exercises', { exact: false });

    await fireEvent.press(screen.getByTestId('my-template-0'));
    expect(mockPush).toHaveBeenCalledWith('/workout');
    const a = useWorkoutStore.getState().active!;
    expect(a.name).toBe('Leg day');
    expect(a.templateId).toBe(legs.id);
    expect(a.templateDayId).toBe(USER_TEMPLATE_DAY_ID);
    expect(a.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual(exerciseIds(legs));
  });

  it('Edit opens the editor for that template; Copy on a built-in day opens a copy', async () => {
    const legs = await createLegs();
    await render(<LogScreen />);
    await fireEvent.press(screen.getByTestId('my-template-edit-0'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/template-editor', params: { id: legs.id } });

    await fireEvent.press(screen.getByTestId('template-ppl'));
    await fireEvent.press(screen.getByTestId('template-copy-ppl-push'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/template-editor',
      params: { fromTemplate: 'ppl', fromDay: 'push' },
    });
  });
});
