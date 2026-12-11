import {
  DEFAULT_SETS_PER_EXERCISE,
  TEMPLATE_MAX_EXERCISES,
  TEMPLATE_MAX_SETS,
  TEMPLATE_NAME_MAX_LENGTH,
} from '../../config/tuning';
import { TEMPLATES, type Template } from '../../data/templates';
import { startFromTemplate } from '../activeWorkout';
import {
  USER_TEMPLATE_DAY_ID,
  addDraftExercise,
  buildUserTemplate,
  draftFromBuiltInDay,
  draftFromUserTemplate,
  emptyDraft,
  moveDraftExercise,
  parseUserTemplates,
  removeDraftExercise,
  renameDraft,
  setDraftSets,
  validateDraft,
  type TemplateDraft,
} from '../userTemplates';

const draft = (name: string, ids: string[], sets = 3): TemplateDraft => ({
  name,
  exercises: ids.map((exerciseId) => ({ exerciseId, sets })),
});

describe('template drafts: editing', () => {
  it('an empty draft has no name and no exercises', () => {
    expect(emptyDraft()).toEqual({ name: '', exercises: [] });
  });

  it('adding an exercise appends it with the default set count; inputs are not mutated', () => {
    const d0 = emptyDraft();
    const d1 = addDraftExercise(d0, 'bench_press');
    const d2 = addDraftExercise(d1, 'back_squat');
    expect(d0.exercises).toEqual([]);
    expect(d2.exercises).toEqual([
      { exerciseId: 'bench_press', sets: DEFAULT_SETS_PER_EXERCISE },
      { exerciseId: 'back_squat', sets: DEFAULT_SETS_PER_EXERCISE },
    ]);
  });

  it('adding past the exercise limit does nothing', () => {
    let d = emptyDraft();
    for (let i = 0; i < TEMPLATE_MAX_EXERCISES; i++) d = addDraftExercise(d, 'plank');
    expect(addDraftExercise(d, 'bench_press')).toBe(d);
  });

  it('removes by position (out of range: unchanged)', () => {
    const d = draft('A', ['bench_press', 'back_squat', 'deadlift']);
    expect(removeDraftExercise(d, 1).exercises.map((e) => e.exerciseId)).toEqual(['bench_press', 'deadlift']);
    expect(removeDraftExercise(d, 5)).toBe(d);
  });

  it('moves up and down; moving past either end is a no-op', () => {
    const d = draft('A', ['bench_press', 'back_squat', 'deadlift']);
    expect(moveDraftExercise(d, 2, -1).exercises.map((e) => e.exerciseId)).toEqual([
      'bench_press',
      'deadlift',
      'back_squat',
    ]);
    expect(moveDraftExercise(d, 0, 1).exercises.map((e) => e.exerciseId)).toEqual([
      'back_squat',
      'bench_press',
      'deadlift',
    ]);
    expect(moveDraftExercise(d, 0, -1)).toBe(d);
    expect(moveDraftExercise(d, 2, 1)).toBe(d);
  });

  it('set count is clamped to 1..TEMPLATE_MAX_SETS and floored', () => {
    const d = draft('A', ['bench_press']);
    expect(setDraftSets(d, 0, 5).exercises[0].sets).toBe(5);
    expect(setDraftSets(d, 0, 0).exercises[0].sets).toBe(1);
    expect(setDraftSets(d, 0, -3).exercises[0].sets).toBe(1);
    expect(setDraftSets(d, 0, TEMPLATE_MAX_SETS + 4).exercises[0].sets).toBe(TEMPLATE_MAX_SETS);
    expect(setDraftSets(d, 0, 2.7).exercises[0].sets).toBe(2);
    expect(setDraftSets(d, 3, 2)).toBe(d);
  });

  it('rename keeps the text as typed (trimmed only when built)', () => {
    expect(renameDraft(emptyDraft(), '  Leg day ').name).toBe('  Leg day ');
  });
});

describe('template drafts: validation', () => {
  it('a named draft with one known exercise is valid', () => {
    expect(validateDraft(draft('Leg day', ['back_squat']))).toEqual([]);
  });

  it('a blank or whitespace name is name_empty', () => {
    expect(validateDraft(draft('', ['back_squat']))).toEqual(['name_empty']);
    expect(validateDraft(draft('   ', ['back_squat']))).toEqual(['name_empty']);
  });

  it('a name over the limit (after trimming) is name_too_long; at the limit is fine', () => {
    const atLimit = 'x'.repeat(TEMPLATE_NAME_MAX_LENGTH);
    expect(validateDraft(draft(`  ${atLimit}  `, ['back_squat']))).toEqual([]);
    expect(validateDraft(draft(`${atLimit}x`, ['back_squat']))).toEqual(['name_too_long']);
  });

  it('no exercises is no_exercises; both errors are reported together', () => {
    expect(validateDraft(draft('Leg day', []))).toEqual(['no_exercises']);
    expect(validateDraft(draft('', []))).toEqual(['name_empty', 'no_exercises']);
  });

  it('too many exercises, a bad set count, or an unknown exercise id are errors', () => {
    const many = draft('A', Array.from({ length: TEMPLATE_MAX_EXERCISES + 1 }, () => 'plank'));
    expect(validateDraft(many)).toEqual(['too_many_exercises']);
    expect(validateDraft(draft('A', ['plank'], 0))).toEqual(['bad_sets']);
    expect(validateDraft(draft('A', ['plank'], TEMPLATE_MAX_SETS + 1))).toEqual(['bad_sets']);
    expect(validateDraft(draft('A', ['plank'], 1.5))).toEqual(['bad_sets']);
    expect(validateDraft(draft('A', ['not_a_lift']))).toEqual(['unknown_exercise']);
  });
});

describe('user templates: build, copy, start', () => {
  it('builds a one-day template named after the draft (trimmed)', () => {
    const t = buildUserTemplate(draft('  Leg day ', ['back_squat', 'leg_press'], 4), 'user-1');
    expect(t).toEqual({
      id: 'user-1',
      name: 'Leg day',
      days: [
        {
          id: USER_TEMPLATE_DAY_ID,
          name: 'Leg day',
          exercises: [
            { exerciseId: 'back_squat', sets: 4 },
            { exerciseId: 'leg_press', sets: 4 },
          ],
        },
      ],
    });
  });

  it('refuses to build an invalid draft', () => {
    expect(() => buildUserTemplate(draft('', ['back_squat']), 'user-1')).toThrow(/name_empty/);
    expect(() => buildUserTemplate(draft('A', []), 'user-1')).toThrow(/no_exercises/);
  });

  it('a user template round-trips back into an equal draft', () => {
    const d = draft('Leg day', ['back_squat', 'leg_press'], 2);
    expect(draftFromUserTemplate(buildUserTemplate(d, 'user-1'))).toEqual(d);
  });

  it('copying a built-in day gives a draft with its exercises and a "(copy)" name', () => {
    const ppl = TEMPLATES.find((t) => t.id === 'ppl')!;
    const push = ppl.days.find((d) => d.id === 'push')!;
    const d = draftFromBuiltInDay('ppl', 'push');
    expect(d).toEqual({ name: 'Push (copy)', exercises: push.exercises.map((e) => ({ ...e })) });
    expect(validateDraft(d!)).toEqual([]);
    expect(draftFromBuiltInDay('ppl', 'nope')).toBeNull();
    expect(draftFromBuiltInDay('nope', 'push')).toBeNull();
  });

  it('a user template starts like a built-in: its exercises, each with its set count', () => {
    const t = buildUserTemplate(
      { name: 'Arms', exercises: [{ exerciseId: 'barbell_curl', sets: 2 }, { exerciseId: 'tricep_pushdown', sets: 4 }] },
      'user-1',
    );
    let n = 0;
    const w = startFromTemplate('user-1', USER_TEMPLATE_DAY_ID, new Date(2026, 5, 1, 18), () => `id${++n}`, [
      ...TEMPLATES,
      t,
    ]);
    expect(w.name).toBe('Arms');
    expect(w.templateId).toBe('user-1');
    expect(w.templateDayId).toBe(USER_TEMPLATE_DAY_ID);
    expect(w.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([
      ['barbell_curl', 2],
      ['tricep_pushdown', 4],
    ]);
  });
});

describe('user templates: parsing what storage holds', () => {
  const good: Template = buildUserTemplate(draft('Leg day', ['back_squat']), 'user-1');

  it('null, junk, or a non-array is an empty list', () => {
    expect(parseUserTemplates(null)).toEqual([]);
    expect(parseUserTemplates('not json')).toEqual([]);
    expect(parseUserTemplates('{"a":1}')).toEqual([]);
  });

  it('keeps well-formed templates and drops malformed ones', () => {
    const raw = JSON.stringify([
      good,
      { id: 'user-2' },
      { id: 'user-3', name: 'X', days: [{ id: 'main', name: 'X', exercises: [{ exerciseId: 1, sets: 2 }] }] },
      null,
    ]);
    expect(parseUserTemplates(raw)).toEqual([good]);
  });

  it('a JSON round trip of built templates is lossless', () => {
    const list = [good, buildUserTemplate(draft('Arms', ['barbell_curl'], 2), 'user-2')];
    expect(parseUserTemplates(JSON.stringify(list))).toEqual(list);
  });
});
