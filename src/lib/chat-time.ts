// How times read in the chat, in the team's time zone.
import { TZ } from "./clock";

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
export const clockTime = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export function dayLabel(d: Date, now = new Date()) {
  if (dayKey(d) === dayKey(now)) return "Today";
  if (dayKey(d) === dayKey(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return d.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** In the list: the time for today, otherwise the day. */
export const listTime = (d: Date, now = new Date()) =>
  dayKey(d) === dayKey(now) ? clockTime(d) : dayLabel(d, now) === "Yesterday" ? "Yesterday" : d.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
