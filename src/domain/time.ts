import type { SimTime } from "./types";

/** Durations in milliseconds, for arithmetic on `SimTime`. */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;

/** Midnight at the start of the day containing `t`. */
export const dayStartOf = (t: SimTime): SimTime => t - (t % DAY);

/** Midnight on the Monday of the week containing `t`. */
export function weekStartOf(t: SimTime): SimTime {
  const midnight = dayStartOf(t);
  const daysSinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return midnight - daysSinceMonday * DAY;
}
