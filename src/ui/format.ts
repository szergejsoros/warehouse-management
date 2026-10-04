import { DAY, HOUR, MINUTE } from "@/domain/time";
import type { SimTime } from "@/domain/types";

// Sim times are depot wall-clock encoded as UTC (see `SimTime`), so always format in UTC.
const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });

/** "Mon 5 Oct" */
export const formatSimDay = (t: SimTime) => dayFormat.format(t).replace(",", "");

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

/** "5 Oct" */
export const formatSimDate = (t: SimTime) => dateFormat.format(t);

/** "26,500", "43.7" */
export const formatNumber = (n: number) => numberFormat.format(n);

/** "07:00" */
export const formatSimTime = (t: SimTime) => timeFormat.format(t);

/** "2d 6h", "3h 20m", "45m", or "passed" once the moment has gone. */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return "passed";
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** "1 vault", "3 vaults" */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
