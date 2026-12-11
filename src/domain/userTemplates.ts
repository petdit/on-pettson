// User-created templates (M3 Log). Pure: ids are arguments. Every edit returns a new draft;
// inputs are never mutated.
//
// A user template is a `Template` (src/data/templates.ts) with exactly one day, whose id is
// USER_TEMPLATE_DAY_ID and whose name is the template's name, so it starts like a built-in day.
// Built-in templates are read-only: "copy" a built-in day into a new user template instead.

import {
  DEFAULT_SETS_PER_EXERCISE,
  TEMPLATE_MAX_EXERCISES,
  TEMPLATE_MAX_SETS,
  TEMPLATE_NAME_MAX_LENGTH,
} from '../config/tuning';
import { exerciseById } from '../data/exercises';
import { TEMPLATES, type Template, type TemplateExercise } from '../data/templates';

/** The single day of every user template. */
export const USER_TEMPLATE_DAY_ID = 'main';

/** What the editor holds while editing. The name is kept as typed; it is trimmed on build. */
export interface TemplateDraft {
  readonly name: string;
  readonly exercises: readonly TemplateExercise[];
}

export type TemplateError =
  | 'name_empty'
  | 'name_too_long'
  | 'no_exercises'
  | 'too_many_exercises'
  | 'bad_sets'
  | 'unknown_exercise';

export function emptyDraft(): TemplateDraft {
  return { name: '', exercises: [] };
}

export function renameDraft(d: TemplateDraft, name: string): TemplateDraft {
  return { ...d, name };
}

/** Append an exercise with the default set count. At the exercise limit: unchanged. */
export function addDraftExercise(d: TemplateDraft, exerciseId: string): TemplateDraft {
  if (d.exercises.length >= TEMPLATE_MAX_EXERCISES) return d;
  return { ...d, exercises: [...d.exercises, { exerciseId, sets: DEFAULT_SETS_PER_EXERCISE }] };
}

const inRange = (d: TemplateDraft, index: number) =>
  Number.isInteger(index) && index >= 0 && index < d.exercises.length;

export function removeDraftExercise(d: TemplateDraft, index: number): TemplateDraft {
  if (!inRange(d, index)) return d;
  return { ...d, exercises: d.exercises.filter((_, i) => i !== index) };
}

/** Move a row by `delta` (-1 up, +1 down). Past either end: unchanged. */
export function moveDraftExercise(d: TemplateDraft, index: number, delta: number): TemplateDraft {
  const to = index + delta;
  if (!inRange(d, index) || !inRange(d, to) || to === index) return d;
  const list = [...d.exercises];
  const [row] = list.splice(index, 1);
  list.splice(to, 0, row);
  return { ...d, exercises: list };
}

/** Set a row's set count, floored and clamped to 1..TEMPLATE_MAX_SETS. */
export function setDraftSets(d: TemplateDraft, index: number, sets: number): TemplateDraft {
  if (!inRange(d, index)) return d;
  const n = Number.isFinite(sets) ? Math.min(TEMPLATE_MAX_SETS, Math.max(1, Math.floor(sets))) : 1;
  return { ...d, exercises: d.exercises.map((e, i) => (i === index ? { ...e, sets: n } : e)) };
}

/** Every problem with the draft, in a fixed order; empty when it can be saved. */
export function validateDraft(d: TemplateDraft): TemplateError[] {
  const errors: TemplateError[] = [];
  const name = d.name.trim();
  if (name.length === 0) errors.push('name_empty');
  else if (name.length > TEMPLATE_NAME_MAX_LENGTH) errors.push('name_too_long');
  if (d.exercises.length === 0) errors.push('no_exercises');
  else if (d.exercises.length > TEMPLATE_MAX_EXERCISES) errors.push('too_many_exercises');
  if (d.exercises.some((e) => !Number.isInteger(e.sets) || e.sets < 1 || e.sets > TEMPLATE_MAX_SETS)) {
    errors.push('bad_sets');
  }
  if (d.exercises.some((e) => !exerciseById(e.exerciseId))) errors.push('unknown_exercise');
  return errors;
}

/** The saved template for a valid draft. Throws (listing the errors) on an invalid one. */
export function buildUserTemplate(d: TemplateDraft, id: string): Template {
  const errors = validateDraft(d);
  if (errors.length > 0) throw new Error(`Invalid template: ${errors.join(', ')}`);
  const name = d.name.trim();
  return {
    id,
    name,
    days: [{ id: USER_TEMPLATE_DAY_ID, name, exercises: d.exercises.map((e) => ({ ...e })) }],
  };
}

/** The draft to edit a saved user template (its first and only day). */
export function draftFromUserTemplate(t: Template): TemplateDraft {
  return { name: t.name, exercises: (t.days[0]?.exercises ?? []).map((e) => ({ ...e })) };
}

/** A new draft copying one built-in template day, named "<day> (copy)". Null if unknown. */
export function draftFromBuiltInDay(templateId: string, dayId: string): TemplateDraft | null {
  const day = TEMPLATES.find((t) => t.id === templateId)?.days.find((d) => d.id === dayId);
  if (!day) return null;
  return { name: `${day.name} (copy)`, exercises: day.exercises.map((e) => ({ ...e })) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const isTemplateExercise = (v: unknown): v is TemplateExercise =>
  isObject(v) && typeof v.exerciseId === 'string' && typeof v.sets === 'number';

const isTemplate = (v: unknown): v is Template =>
  isObject(v) &&
  typeof v.id === 'string' &&
  typeof v.name === 'string' &&
  Array.isArray(v.days) &&
  v.days.length > 0 &&
  v.days.every(
    (d: unknown) =>
      isObject(d) &&
      typeof d.id === 'string' &&
      typeof d.name === 'string' &&
      Array.isArray(d.exercises) &&
      d.exercises.every(isTemplateExercise),
  );

/** The saved user templates. Missing, unreadable, or malformed entries are dropped. */
export function parseUserTemplates(raw: string | null): Template[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  return Array.isArray(data) ? data.filter(isTemplate) : [];
}
