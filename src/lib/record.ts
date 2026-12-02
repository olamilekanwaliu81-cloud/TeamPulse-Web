// A person's record: every check-in answer, month by month, with what was missed. Pure: no database. Tested in record.test.ts.
// Used by the Records pages and by the PDF download, so both show exactly the same thing.

import { CI, KEYS, dmyDay, monthLabel, occurrence, parseDay, ymd, type Day, type Key } from "./checkins";
import type { Answer } from "./answers";

export type Line = { label: string; value: string | string[] };
/** answered: they replied. missed: the window closed without a reply. open: the window is open and no reply yet. */
export type Item = { key: Key; title: string; date: Day; state: "answered" | "missed" | "open"; answeredOn?: Day; lines: Line[] };
export type Paid = "paid" | "unpaid" | "none" | "open" | "na";
export type MonthRecord = { month: Day; label: string; items: Item[]; paid: Paid };

export const RANGES = ["3", "6", "12", "all"] as const;
export type Range = (typeof RANGES)[number];
export const RANGE_LABEL: Record<Range, string> = { "3": "Last 3 months", "6": "Last 6 months", "12": "Last 12 months", all: "Everything" };
export const parseRange = (v: unknown): Range => ((RANGES as readonly string[]).includes(v as string) ? (v as Range) : "6");

const usd = (n: unknown) => (typeof n === "number" ? "$" + Math.round(n).toLocaleString("en-US") : "—");
const num = (n: unknown) => (typeof n === "number" ? n.toLocaleString("en-US") : "—");
const yes = (v: unknown) => v === "yes" || v === true;

/** Every detail of one answer, in words. Nothing is cut short. */
export function detailsOf(a: Answer): Line[] {
  const x = a.answers, { y, m } = parseDay(a.month);
  switch (a.key) {
    case "earn":
      return [
        { label: "Money made this month", value: x.earn === "none" ? "Nothing yet" : usd(x.earn) },
        { label: "Active orders", value: num(x.orders) },
        { label: "Orders delivered and accepted", value: num(x.delivered) },
        { label: "Money dropping into the account", value: Number(x.drop) > 0 ? `${usd(x.drop)}${typeof x.clears === "string" ? ` on ${dmyDay(x.clears)}` : ""}` : "None reported" },
      ];
    case "ppv":
      return [{ label: "PPV planned", value: num(x.ppv) }, { label: "Team QPV planned", value: num(x.qpv) }];
    case "ppvdone":
    case "qpvdone": {
      const w = a.key === "ppvdone" ? "PPV" : "QPV", n = num(x.actual), p = typeof x.planned === "number" ? x.planned : null;
      return [
        { label: `${w} planned on the 14th`, value: p == null ? "No plan was given" : num(p) },
        { label: `${w} confirmed`, value: x.done ? `${n}, as planned` : p == null ? n : `${n}, not the ${num(p)} planned` },
      ];
    }
    case "plan": {
      const goals = Array.isArray(x.goals) ? (x.goals as unknown[]).map((g) => (Array.isArray(g) ? `${g[0]} ${g[1]}` : String(g))) : [];
      const next = monthLabel(y, m + 1);
      return [
        { label: `Goals for ${next}`, value: goals.length ? goals : "None written" },
        { label: "People to sign", value: num(x.signups) },
        { label: "Money to make", value: typeof x.target === "string" ? x.target : "—" },
        { label: `PPV planned for ${next}`, value: num(x.pp) },
        { label: `QPV planned for ${next}`, value: num(x.pq) },
      ];
    }
    case "paid":
      return [{ label: "Monthly responsibility", value: x.paid === true ? "Paid" : "Not paid yet" }];
    case "signup": {
      const s = Array.isArray(x.steps) ? (x.steps as number[]) : [0, 0, 0, 0];
      return [
        { label: "Signed anyone this month", value: yes(x.su) ? `Yes, ${num(x.count)}` : "No" },
        { label: "Step-ups in the team", value: `Managers ${s[0] ?? 0}, Senior Managers ${s[1] ?? 0}, Executive Managers ${s[2] ?? 0}, Directors ${s[3] ?? 0}` },
        { label: "Bought tools", value: yes(x.tools) ? "Yes" : "No" },
      ];
    }
  }
}

const monthStart = (d: Day): Day => d.slice(0, 7) + "-01";
const addMonths = (month: Day, n: number): Day => { const { y, m } = parseDay(month); const t = new Date(Date.UTC(y, m + n, 1, 12)); return ymd(t.getUTCFullYear(), t.getUTCMonth(), 1); };

/** The first month to show for a range, never before the month the person joined (or their first answer). */
export function rangeStart(range: Range, today: Day, joined: Day, answers: Answer[] = []): Day {
  const first = [monthStart(joined), ...answers.map((a) => a.month)].sort()[0];
  if (range === "all") return first;
  const start = addMonths(monthStart(today), -(Number(range) - 1));
  return start < first ? first : start;
}

/**
 * Month by month, newest first, from `from` to `to` (months, as YYYY-MM-01; `to` defaults to this month).
 * A question that closed without an answer is shown as missed. Questions that closed before the person joined,
 * and ones that have not opened yet, are left out, and so is a month with nothing in it.
 */
export function buildRecord(answers: Answer[], o: { joined: Day; today: Day; from: Day; to?: Day }): MonthRecord[] {
  const by = new Map(answers.map((a) => [`${a.key}|${a.month}`, a]));
  const last = monthStart(o.to ?? o.today), out: MonthRecord[] = [];
  for (let month = monthStart(o.from); month <= last; month = addMonths(month, 1)) {
    const { y, m } = parseDay(month), items: Item[] = [];
    for (const key of KEYS) {
      const occ = occurrence(key, y, m), a = by.get(`${key}|${month}`);
      if (a) items.push({ key, title: CI[key].title, date: occ.date, state: "answered", answeredOn: a.answeredAt.toISOString().slice(0, 10), lines: detailsOf(a) });
      else if (occ.open > o.today || occ.close < o.joined) continue;
      else items.push({ key, title: CI[key].title, date: occ.date, state: occ.close < o.today ? "missed" : "open", lines: [] });
    }
    const p = items.find((i) => i.key === "paid");
    const paid: Paid = !p ? "na" : p.state === "answered" ? (by.get(`paid|${month}`)?.answers.paid === true ? "paid" : "unpaid") : p.state === "missed" ? "none" : "open";
    if (items.length) out.push({ month, label: `${monthLabel(y, m)} ${y}`, items, paid }); // a month where nothing is due yet is left out
  }
  return out.reverse();
}

/** "Paid 4 of 6 months" for the monthly responsibility, counting only months where it was due. */
export function paidSummary(months: MonthRecord[]): { paid: number; unpaid: number; none: number; due: number } {
  const due = months.filter((m) => m.paid !== "na" && m.paid !== "open");
  return { paid: due.filter((m) => m.paid === "paid").length, unpaid: due.filter((m) => m.paid === "unpaid").length, none: due.filter((m) => m.paid === "none").length, due: due.length };
}

export const PAID_TEXT: Record<Paid, string> = { paid: "Paid", unpaid: "Not paid", none: "No answer", open: "Open", na: "—" };

/** The period in words, for page and PDF headings. */
export function periodText(months: MonthRecord[]): string {
  if (!months.length) return "No months yet";
  const a = months[months.length - 1].label, b = months[0].label;
  return a === b ? a : `${a} to ${b}`;
}
