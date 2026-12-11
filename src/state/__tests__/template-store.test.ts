import { STORAGE_KEYS } from '@/config/storageKeys';
import { TUNING } from '@/config/tuning';
import { TEMPLATES, type Template } from '@/data/templates';
import { USER_TEMPLATE_DAY_ID, type TemplateDraft } from '@/domain/userTemplates';
import { createEventStore } from '@/state/event-store';
import { createTemplateStore } from '@/state/template-store';
import { createWorkoutStore } from '@/state/workout-store';
import type { Repository } from '@/storage/repository';

type MemoryRepo = Repository & { data: Map<string, string> };

function memoryRepo(initial: Record<string, string> = {}): MemoryRepo {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  };
}

const LEGS: TemplateDraft = {
  name: 'Leg day',
  exercises: [
    { exerciseId: 'back_squat', sets: 4 },
    { exerciseId: 'leg_press', sets: 3 },
  ],
};

function store(repo: MemoryRepo = memoryRepo()) {
  let n = 0;
  return createTemplateStore({ repo, makeId: () => `id${++n}` });
}

const saved = (repo: MemoryRepo): Template[] => JSON.parse(repo.data.get(STORAGE_KEYS.userTemplates) ?? 'null');

describe('template store', () => {
  it('starts empty; hydrating an empty repo stays empty', async () => {
    const s = store();
    expect(s.getState().templates).toEqual([]);
    expect(s.getState().hydrated).toBe(false);
    await s.getState().hydrate();
    expect(s.getState().templates).toEqual([]);
    expect(s.getState().hydrated).toBe(true);
  });

  it('creating saves a one-day template under the userTemplates key with a user- id', async () => {
    const repo = memoryRepo();
    const s = store(repo);
    const r = await s.getState().save(LEGS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.template.id).toBe('user-id1');
    expect(r.template.id.startsWith('user-')).toBe(true);
    expect(TEMPLATES.some((t) => t.id === r.template.id)).toBe(false);
    expect(r.template.days).toHaveLength(1);
    expect(s.getState().templates).toEqual([r.template]);
    expect(saved(repo)).toEqual([r.template]);
  });

  it('an invalid draft is refused with its errors and nothing is saved', async () => {
    const repo = memoryRepo();
    const s = store(repo);
    const r = await s.getState().save({ name: ' ', exercises: [] });
    expect(r).toEqual({ ok: false, errors: ['name_empty', 'no_exercises'] });
    expect(s.getState().templates).toEqual([]);
    expect(repo.data.has(STORAGE_KEYS.userTemplates)).toBe(false);
  });

  it('editing replaces the template in place (same id, same position)', async () => {
    const repo = memoryRepo();
    const s = store(repo);
    const a = await s.getState().save(LEGS);
    const b = await s.getState().save({ name: 'Arms', exercises: [{ exerciseId: 'barbell_curl', sets: 3 }] });
    if (!a.ok || !b.ok) throw new Error('setup');
    const edited = await s.getState().save(
      { name: 'Legs v2', exercises: [{ exerciseId: 'leg_press', sets: 5 }] },
      a.template.id,
    );
    expect(edited.ok).toBe(true);
    const list = s.getState().templates;
    expect(list.map((t) => [t.id, t.name])).toEqual([
      [a.template.id, 'Legs v2'],
      [b.template.id, 'Arms'],
    ]);
    expect(list[0].days[0]).toEqual({
      id: USER_TEMPLATE_DAY_ID,
      name: 'Legs v2',
      exercises: [{ exerciseId: 'leg_press', sets: 5 }],
    });
    expect(saved(repo)).toEqual(list);
  });

  it('editing an unknown id is refused', async () => {
    const s = store();
    expect(await s.getState().save(LEGS, 'user-nope')).toEqual({ ok: false, errors: ['unknown_template'] });
  });

  it('a new store (next app launch) reads the saved templates back', async () => {
    const repo = memoryRepo();
    const first = store(repo);
    await first.getState().save(LEGS);
    const relaunched = store(repo);
    await relaunched.getState().hydrate();
    expect(relaunched.getState().templates).toEqual(first.getState().templates);
  });

  it('a save before hydrate finishes waits for it, so saved templates are never dropped', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const earlier = { id: 'user-old', name: 'Old', days: [{ id: USER_TEMPLATE_DAY_ID, name: 'Old', exercises: [{ exerciseId: 'plank', sets: 1 }] }] };
    const base = memoryRepo({ [STORAGE_KEYS.userTemplates]: JSON.stringify([earlier]) });
    const repo: MemoryRepo = {
      ...base,
      getItem: async (k) => {
        await gate;
        return base.getItem(k);
      },
    };
    const s = store(repo);
    const saving = s.getState().save(LEGS);
    release();
    const r = await saving;
    expect(r.ok).toBe(true);
    expect(s.getState().templates.map((t) => t.id)).toEqual(['user-old', 'user-id1']);
    expect(saved(base).map((t) => t.id)).toEqual(['user-old', 'user-id1']);
  });

  it('malformed saved data hydrates to an empty list', async () => {
    const s = store(memoryRepo({ [STORAGE_KEYS.userTemplates]: '{broken' }));
    await s.getState().hydrate();
    expect(s.getState().templates).toEqual([]);
  });
});

describe('workout store: starting a user template', () => {
  it('starts a saved user template through the templates dependency', async () => {
    const repo = memoryRepo();
    const templates = store(repo);
    const r = await templates.getState().save(LEGS);
    if (!r.ok) throw new Error('setup');
    const now = () => new Date(2026, 5, 1, 18);
    const events = createEventStore({
      repo,
      now,
      getInstallId: async () => 'install-1',
      trainingDays: () => [1, 3, 5],
      tuning: TUNING,
    });
    let n = 0;
    const workout = createWorkoutStore({
      repo,
      now,
      makeId: () => `w${++n}`,
      eventStore: events,
      templates: () => [...TEMPLATES, ...templates.getState().templates],
    });
    workout.getState().startFromTemplate(r.template.id, USER_TEMPLATE_DAY_ID);
    const a = workout.getState().active!;
    expect(a.name).toBe('Leg day');
    expect(a.templateId).toBe(r.template.id);
    expect(a.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([
      ['back_squat', 4],
      ['leg_press', 3],
    ]);
  });
});

/** A memory repo whose next `failures` setItem calls reject. */
function failingRepo(failures: number): MemoryRepo {
  const repo = memoryRepo();
  const ok = repo.setItem;
  let left = failures;
  repo.setItem = async (k, v) => {
    if (left > 0) {
      left--;
      throw new Error('disk full');
    }
    return ok(k, v);
  };
  return repo;
}

describe('template store: a failed write', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => log.mockRestore());

  it('creating: returns save_failed and keeps nothing in memory', async () => {
    const repo = failingRepo(1);
    const s = store(repo);
    const r = await s.getState().save(LEGS);
    expect(r).toEqual({ ok: false, errors: ['save_failed'] });
    expect(s.getState().templates).toEqual([]);
    expect(repo.data.has(STORAGE_KEYS.userTemplates)).toBe(false);
  });

  it('editing: returns save_failed and keeps the old version', async () => {
    const repo = failingRepo(0);
    const s = store(repo);
    const first = await s.getState().save(LEGS);
    if (!first.ok) throw new Error('setup');
    const before = s.getState().templates;
    repo.setItem = async () => {
      throw new Error('disk full');
    };
    const r = await s.getState().save({ ...LEGS, name: 'Renamed' }, first.template.id);
    expect(r).toEqual({ ok: false, errors: ['save_failed'] });
    expect(s.getState().templates).toEqual(before);
    expect(saved(repo)).toEqual(before);
  });

  it('a later save still works after a failed one', async () => {
    const repo = failingRepo(1);
    const s = store(repo);
    expect((await s.getState().save(LEGS)).ok).toBe(false);
    const r = await s.getState().save(LEGS);
    expect(r.ok).toBe(true);
    expect(s.getState().templates).toHaveLength(1);
    expect(saved(repo)).toEqual(s.getState().templates);
  });
});
