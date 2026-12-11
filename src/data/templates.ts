// Starter templates (Run 1). Ids are stable: a started workout may record its template and day.
// Never rename an id.
//
// Shape: Template { id, name, days: TemplateDay[] }; TemplateDay { id, name, exercises:
// TemplateExercise[] }; TemplateExercise { exerciseId (an EXERCISES id), sets }. The template-start
// flow picks a template, then a day, and pre-fills that day's exercises with `sets` empty set rows.

import { DEFAULT_SETS_PER_EXERCISE } from '../config/tuning';

export interface TemplateExercise {
  readonly exerciseId: string;
  /** Empty set rows pre-filled when the day is started. */
  readonly sets: number;
}

export interface TemplateDay {
  readonly id: string;
  readonly name: string;
  readonly exercises: readonly TemplateExercise[];
}

export interface Template {
  readonly id: string;
  readonly name: string;
  readonly days: readonly TemplateDay[];
}

const day = (id: string, name: string, exerciseIds: readonly string[]): TemplateDay => ({
  id,
  name,
  exercises: exerciseIds.map((exerciseId) => ({ exerciseId, sets: DEFAULT_SETS_PER_EXERCISE })),
});

export const TEMPLATES: readonly Template[] = [
  {
    id: 'ppl',
    name: 'Push/Pull/Legs',
    days: [
      day('push', 'Push', [
        'bench_press',
        'overhead_press',
        'incline_dumbbell_press',
        'lateral_raise',
        'tricep_pushdown',
      ]),
      day('pull', 'Pull', ['deadlift', 'pull_up', 'barbell_row', 'face_pull', 'barbell_curl']),
      day('legs', 'Legs', [
        'back_squat',
        'romanian_deadlift',
        'leg_press',
        'lying_leg_curl',
        'standing_calf_raise',
      ]),
    ],
  },
  {
    id: 'upper_lower',
    name: 'Upper/Lower',
    days: [
      day('upper', 'Upper', [
        'bench_press',
        'barbell_row',
        'overhead_press',
        'lat_pulldown',
        'dumbbell_curl',
        'tricep_pushdown',
      ]),
      day('lower', 'Lower', [
        'back_squat',
        'romanian_deadlift',
        'leg_press',
        'lying_leg_curl',
        'standing_calf_raise',
        'plank',
      ]),
    ],
  },
  {
    id: 'full_body',
    name: 'Full Body',
    days: [
      day('full_body', 'Full Body', [
        'back_squat',
        'bench_press',
        'barbell_row',
        'overhead_press',
        'romanian_deadlift',
        'pull_up',
      ]),
    ],
  },
];
