// Display helpers for the Log screens. Weights are stored in kg and shown in the units setting.

import { formatWeight, fromKg, type WeightUnit } from '@/domain/units';

/** Stored kg -> "220.5 lb" / "100 kg" (domain formatWeight plus the unit label). */
export function formatWeightLabel(kg: number, unit: WeightUnit): string {
  return `${formatWeight(kg, unit)} ${unit}`;
}

/** An estimate (e.g. est. 1RM) in `unit`, one decimal: 116.67 kg -> "116.7 kg". */
export function formatEstimateLabel(kg: number, unit: WeightUnit): string {
  const n = Math.round(fromKg(kg, unit) * 10) / 10;
  return `${n === 0 ? 0 : n} ${unit}`;
}

/** "60 kg x 8" (stored kg shown in `unit`, then reps). */
export function formatSet(weightKg: number, reps: number, unit: WeightUnit): string {
  return `${formatWeightLabel(weightKg, unit)} x ${reps}`;
}

/** Seconds as m:ss, e.g. 90 -> "1:30". */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Text typed into a number field -> the value to store. Blank -> null; a decimal comma is
 * accepted; anything unparseable -> undefined (leave the stored value alone).
 */
export function parseNumberInput(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Workout length: 45 min, 1 h 5 min; "-" when unknown. Under a minute shows "<1 min". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return '-';
  const min = Math.round(ms / 60000);
  if (min < 1) return '<1 min';
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
}
