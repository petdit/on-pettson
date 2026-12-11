// Exercise library (Run 1): own seed list, no media. Ids are stable: they are saved in workout
// events and referenced by templates and PR history. Never rename an id.

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export interface ExerciseDef {
  readonly id: string;
  readonly name: string;
  /** Primary muscle group. */
  readonly muscleGroup: MuscleGroup;
}

export const EXERCISES: readonly ExerciseDef[] = [
  // Chest
  { id: 'bench_press', name: 'Bench Press', muscleGroup: 'chest' },
  { id: 'incline_bench_press', name: 'Incline Bench Press', muscleGroup: 'chest' },
  { id: 'decline_bench_press', name: 'Decline Bench Press', muscleGroup: 'chest' },
  { id: 'dumbbell_bench_press', name: 'Dumbbell Bench Press', muscleGroup: 'chest' },
  { id: 'incline_dumbbell_press', name: 'Incline Dumbbell Press', muscleGroup: 'chest' },
  { id: 'dumbbell_fly', name: 'Dumbbell Fly', muscleGroup: 'chest' },
  { id: 'cable_fly', name: 'Cable Fly', muscleGroup: 'chest' },
  { id: 'chest_dip', name: 'Chest Dip', muscleGroup: 'chest' },
  { id: 'push_up', name: 'Push-Up', muscleGroup: 'chest' },
  { id: 'machine_chest_press', name: 'Machine Chest Press', muscleGroup: 'chest' },
  // Back
  { id: 'deadlift', name: 'Deadlift', muscleGroup: 'back' },
  { id: 'barbell_row', name: 'Barbell Row', muscleGroup: 'back' },
  { id: 'dumbbell_row', name: 'Dumbbell Row', muscleGroup: 'back' },
  { id: 'seated_cable_row', name: 'Seated Cable Row', muscleGroup: 'back' },
  { id: 'pull_up', name: 'Pull-Up', muscleGroup: 'back' },
  { id: 'chin_up', name: 'Chin-Up', muscleGroup: 'back' },
  { id: 'lat_pulldown', name: 'Lat Pulldown', muscleGroup: 'back' },
  { id: 't_bar_row', name: 'T-Bar Row', muscleGroup: 'back' },
  { id: 'chest_supported_row', name: 'Chest-Supported Row', muscleGroup: 'back' },
  { id: 'straight_arm_pulldown', name: 'Straight-Arm Pulldown', muscleGroup: 'back' },
  { id: 'back_extension', name: 'Back Extension', muscleGroup: 'back' },
  // Shoulders
  { id: 'overhead_press', name: 'Overhead Press', muscleGroup: 'shoulders' },
  { id: 'dumbbell_shoulder_press', name: 'Dumbbell Shoulder Press', muscleGroup: 'shoulders' },
  { id: 'arnold_press', name: 'Arnold Press', muscleGroup: 'shoulders' },
  { id: 'lateral_raise', name: 'Lateral Raise', muscleGroup: 'shoulders' },
  { id: 'front_raise', name: 'Front Raise', muscleGroup: 'shoulders' },
  { id: 'rear_delt_fly', name: 'Rear Delt Fly', muscleGroup: 'shoulders' },
  { id: 'face_pull', name: 'Face Pull', muscleGroup: 'shoulders' },
  { id: 'upright_row', name: 'Upright Row', muscleGroup: 'shoulders' },
  { id: 'barbell_shrug', name: 'Barbell Shrug', muscleGroup: 'shoulders' },
  // Biceps
  { id: 'barbell_curl', name: 'Barbell Curl', muscleGroup: 'biceps' },
  { id: 'dumbbell_curl', name: 'Dumbbell Curl', muscleGroup: 'biceps' },
  { id: 'hammer_curl', name: 'Hammer Curl', muscleGroup: 'biceps' },
  { id: 'preacher_curl', name: 'Preacher Curl', muscleGroup: 'biceps' },
  { id: 'cable_curl', name: 'Cable Curl', muscleGroup: 'biceps' },
  // Triceps
  { id: 'tricep_pushdown', name: 'Tricep Pushdown', muscleGroup: 'triceps' },
  { id: 'overhead_tricep_extension', name: 'Overhead Tricep Extension', muscleGroup: 'triceps' },
  { id: 'skull_crusher', name: 'Skull Crusher', muscleGroup: 'triceps' },
  { id: 'close_grip_bench_press', name: 'Close-Grip Bench Press', muscleGroup: 'triceps' },
  { id: 'tricep_dip', name: 'Tricep Dip', muscleGroup: 'triceps' },
  // Quads
  { id: 'back_squat', name: 'Back Squat', muscleGroup: 'quads' },
  { id: 'front_squat', name: 'Front Squat', muscleGroup: 'quads' },
  { id: 'leg_press', name: 'Leg Press', muscleGroup: 'quads' },
  { id: 'leg_extension', name: 'Leg Extension', muscleGroup: 'quads' },
  { id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', muscleGroup: 'quads' },
  { id: 'walking_lunge', name: 'Walking Lunge', muscleGroup: 'quads' },
  { id: 'goblet_squat', name: 'Goblet Squat', muscleGroup: 'quads' },
  { id: 'hack_squat', name: 'Hack Squat', muscleGroup: 'quads' },
  // Hamstrings
  { id: 'romanian_deadlift', name: 'Romanian Deadlift', muscleGroup: 'hamstrings' },
  { id: 'lying_leg_curl', name: 'Lying Leg Curl', muscleGroup: 'hamstrings' },
  { id: 'seated_leg_curl', name: 'Seated Leg Curl', muscleGroup: 'hamstrings' },
  { id: 'good_morning', name: 'Good Morning', muscleGroup: 'hamstrings' },
  // Glutes
  { id: 'hip_thrust', name: 'Hip Thrust', muscleGroup: 'glutes' },
  { id: 'glute_bridge', name: 'Glute Bridge', muscleGroup: 'glutes' },
  { id: 'cable_kickback', name: 'Cable Kickback', muscleGroup: 'glutes' },
  // Calves
  { id: 'standing_calf_raise', name: 'Standing Calf Raise', muscleGroup: 'calves' },
  { id: 'seated_calf_raise', name: 'Seated Calf Raise', muscleGroup: 'calves' },
  // Core
  { id: 'plank', name: 'Plank', muscleGroup: 'core' },
  { id: 'hanging_leg_raise', name: 'Hanging Leg Raise', muscleGroup: 'core' },
  { id: 'cable_crunch', name: 'Cable Crunch', muscleGroup: 'core' },
  { id: 'ab_wheel_rollout', name: 'Ab Wheel Rollout', muscleGroup: 'core' },
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export function exerciseById(id: string): ExerciseDef | undefined {
  return BY_ID.get(id);
}
