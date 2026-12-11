import { EXERCISES, MUSCLE_GROUPS, exerciseById } from '../exercises';
import { TEMPLATES } from '../templates';

describe('exercise library', () => {
  it('has 55-65 exercises', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(55);
    expect(EXERCISES.length).toBeLessThanOrEqual(65);
  });

  it('has unique ids', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique names (case-insensitive)', () => {
    const names = EXERCISES.map((e) => e.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('ids are stable snake_case strings and names are non-empty', () => {
    for (const e of EXERCISES) {
      expect(e.id).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/);
      expect(e.name.trim()).not.toBe('');
    }
  });

  it('every muscle group is valid', () => {
    const valid = new Set<string>(MUSCLE_GROUPS);
    for (const e of EXERCISES) {
      expect(valid.has(e.muscleGroup)).toBe(true);
    }
  });

  it('exerciseById finds every exercise and returns undefined for unknown ids', () => {
    for (const e of EXERCISES) expect(exerciseById(e.id)).toBe(e);
    expect(exerciseById('not_a_lift')).toBeUndefined();
  });
});

describe('starter templates', () => {
  it('are exactly push/pull/legs, upper/lower, full body', () => {
    expect(TEMPLATES.map((t) => t.name)).toEqual(['Push/Pull/Legs', 'Upper/Lower', 'Full Body']);
  });

  it('have unique template ids and unique day ids within a template', () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TEMPLATES) {
      const dayIds = t.days.map((d) => d.id);
      expect(new Set(dayIds).size).toBe(dayIds.length);
    }
  });

  it('have the expected days', () => {
    const days = Object.fromEntries(TEMPLATES.map((t) => [t.name, t.days.map((d) => d.name)]));
    expect(days['Push/Pull/Legs']).toEqual(['Push', 'Pull', 'Legs']);
    expect(days['Upper/Lower']).toEqual(['Upper', 'Lower']);
    expect(days['Full Body'].length).toBeGreaterThanOrEqual(1);
  });

  it('every template day is non-empty', () => {
    for (const t of TEMPLATES) {
      expect(t.days.length).toBeGreaterThan(0);
      for (const d of t.days) expect(d.exercises.length).toBeGreaterThan(0);
    }
  });

  it('every template exercise id exists in the library', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    for (const t of TEMPLATES) {
      for (const d of t.days) {
        for (const x of d.exercises) expect(ids.has(x.exerciseId)).toBe(true);
      }
    }
  });

  it('every template exercise has a positive whole set count and no exercise repeats within a day', () => {
    for (const t of TEMPLATES) {
      for (const d of t.days) {
        for (const x of d.exercises) {
          expect(Number.isInteger(x.sets)).toBe(true);
          expect(x.sets).toBeGreaterThan(0);
        }
        const exIds = d.exercises.map((x) => x.exerciseId);
        expect(new Set(exIds).size).toBe(exIds.length);
      }
    }
  });
});
