// Every tunable number lives here. Assumed values carry `// ASSUMED: <what>`.
// Later milestones fill this file in.

/** Day-of-week numbers as returned by Date#getDay(): 0 = Sunday ... 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Training schedule used before onboarding exists (M0-M5): Mon/Wed/Fri (PLAN design calls). */
export const DEFAULT_TRAINING_DAYS: readonly Weekday[] = [1, 3, 5];
