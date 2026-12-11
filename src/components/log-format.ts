// Display helpers for the Log screens. Units are kg until the units setting lands (M3/M6).

/** 62.5 -> "62.5", 60 -> "60". */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 100) / 100);
}

/** "60 x 8" (weight in kg, then reps). */
export function formatSet(weightKg: number, reps: number): string {
  return `${formatKg(weightKg)} x ${reps}`;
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
