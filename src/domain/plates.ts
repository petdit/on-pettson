// Plate calculator. Pure: everything is in one unit (the caller's), the setup is passed in
// (the app uses PLATE_SETUP[unit] from src/config/tuning.ts).

export interface PlateSetup {
  /** Bar weight. */
  readonly bar: number;
  /** Plate sizes available for ONE side, any order; each usable any number of times. */
  readonly plates: readonly number[];
}

export type PlateResult =
  /** `perSide` loads the bar to exactly `target`. */
  | { readonly kind: 'exact'; readonly target: number; readonly total: number; readonly perSide: number[] }
  /**
   * `target` cannot be made with the plate set. `total` is the nearest achievable weight BELOW
   * it (at least the bar alone) and `perSide` loads that weight.
   */
  | { readonly kind: 'not_reachable'; readonly target: number; readonly total: number; readonly perSide: number[] }
  /** `target` is lighter than the bar (or not a number): nothing to load. */
  | { readonly kind: 'below_bar'; readonly target: number; readonly bar: number };

/** Work in hundredths so 1.25 / 2.5 plates add up without float error. */
const SCALE = 100;
const EPS = 1e-6;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * Plates for one side of the bar to reach `target` total (bar + both sides), fewest plates
 * first, ties going to the heavier plates; `perSide` is listed heaviest first.
 * Unreachable targets fall back to the nearest lower achievable weight (`not_reachable`).
 */
export function calculatePlates(target: number, setup: PlateSetup): PlateResult {
  const { bar } = setup;
  if (!(target >= bar)) return { kind: 'below_bar', target, bar };

  const sizes = [...new Set(setup.plates)].filter((p) => p > 0).sort((a, b) => b - a);
  const units = sizes.map((p) => Math.round(p * SCALE));
  const step = units.reduce((g, u) => gcd(g, u), 0) || 1;
  const coins = units.map((u) => u / step);

  // Largest per-side load (in steps) that does not overshoot the target.
  const perSideMax = Math.floor(((target - bar) * SCALE) / 2 / step + EPS);

  // fewest[n] = fewest plates summing to n steps (-1 = impossible).
  const fewest = new Int32Array(perSideMax + 1).fill(-1);
  fewest[0] = 0;
  for (let n = 1; n <= perSideMax; n++) {
    let best = -1;
    for (const c of coins) {
      if (c <= n && fewest[n - c] >= 0 && (best < 0 || fewest[n - c] + 1 < best)) best = fewest[n - c] + 1;
    }
    fewest[n] = best;
  }

  let n = perSideMax;
  while (fewest[n] < 0) n--; // fewest[0] = 0 stops this

  const loadSteps = n;
  // Rebuild heaviest-first: take the heaviest plate that keeps the count minimal.
  const perSide: number[] = [];
  while (n > 0) {
    const i = coins.findIndex((c) => c <= n && fewest[n - c] === fewest[n] - 1);
    perSide.push(sizes[i]);
    n -= coins[i];
  }

  const total = Math.round(bar * SCALE + 2 * loadSteps * step) / SCALE;
  const kind = Math.abs(total - target) < EPS ? 'exact' : 'not_reachable';
  return { kind, target, total, perSide };
}
