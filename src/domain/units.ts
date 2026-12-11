// Weight units. Weights are always stored in kg; the units setting only changes what is shown
// and how typed text is read. Pure: no React, no storage.

export type WeightUnit = 'kg' | 'lb';

export const WEIGHT_UNITS: readonly WeightUnit[] = ['kg', 'lb'];

/** 1 kg = 2.20462 lb (PLAN M3: 100 kg shows as 220.5 lb). A definition, not a tunable. */
export const LB_PER_KG = 2.20462;
export const KG_PER_LB = 1 / LB_PER_KG;

export function isWeightUnit(x: unknown): x is WeightUnit {
  return x === 'kg' || x === 'lb';
}

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG;
}

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG;
}

/** Stored kg -> the number in `unit` (unrounded). */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kgToLb(kg);
}

/** A number in `unit` -> kg to store (unrounded, so an lb entry round-trips exactly). */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : lbToKg(value);
}

/** Decimals shown: lb to one decimal; kg to two, so 1.25 kg plates (61.25) stay visible. */
const DECIMALS: Record<WeightUnit, number> = { kg: 2, lb: 1 };

/**
 * Stored kg -> display text in `unit`, without the unit label. Trailing zeros dropped:
 * 100 kg -> "220.5" (lb), "100" (kg); 61.25 kg -> "61.25" (kg).
 */
export function formatWeight(kg: number, unit: WeightUnit): string {
  const f = 10 ** DECIMALS[unit];
  const rounded = Math.round(fromKg(kg, unit) * f) / f;
  return String(rounded === 0 ? 0 : rounded); // no "-0"
}

/**
 * Text typed into a weight field in `unit` -> kg to store. Blank -> null; a decimal comma is
 * accepted; unparseable or negative -> undefined (leave the stored value alone).
 */
export function parseWeightEntry(text: string, unit: WeightUnit): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return toKg(n, unit);
}

/**
 * Text typed into a weight field that shows `currentKg` -> kg to store. If the text is the
 * number the field shows (formatWeight of currentKg), the stored kg is kept as is, so editing
 * and re-typing a rounded lb display never drifts the stored weight. Otherwise parseWeightEntry.
 */
export function parseWeightEdit(text: string, unit: WeightUnit, currentKg: number | null): number | null | undefined {
  const kg = parseWeightEntry(text, unit);
  if (kg === null || kg === undefined || currentKg === null) return kg;
  const typed = Number(text.trim().replace(',', '.'));
  return typed === Number(formatWeight(currentKg, unit)) ? currentKg : kg;
}
