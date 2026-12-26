// Plain rules, no database. Tested in rules.test.ts.

// Titles above Director follow NeoLife's compensation plan for Africa (April 2023), the one that applies in Nigeria.
// Never take figures from the US plan: its bonus chart differs. Each title also needs 4,000 QPV a month;
// `need` is what it asks beyond that. A stored rank is the position in this list, so only ever add at the end.
const team = (name: string, legs: number, gpv: string) => ({ name, qpv: 4000, need: `${legs} Director ${legs === 1 ? "leg" : "legs"} and ${gpv} group PV, in 3 months out of 6` });

export const RANKS: readonly { name: string; qpv: number; need?: string }[] = [
  { name: "Distributor", qpv: 0 },
  { name: "Manager", qpv: 500 },
  { name: "Senior Manager", qpv: 1000 },
  { name: "Executive Manager", qpv: 2000 },
  { name: "Director", qpv: 4000 },
  { name: "Emerald Director", qpv: 4000, need: "Qualified Director 3 months in a row" },
  team("Sapphire Director", 1, "10,000"),
  team("1 Ruby Director", 3, "20,000"),
  team("2 Ruby Director", 4, "30,000"),
  team("3 Ruby Director", 5, "50,000"),
  team("4 Ruby Director", 6, "100,000"),
  team("5 Ruby Director", 8, "150,000"),
  team("1 Diamond Director", 10, "200,000"),
  team("2 Diamond Director", 12, "250,000"),
  team("3 Diamond Director", 14, "300,000"),
  team("4 Diamond Director", 16, "400,000"),
  team("5 Diamond Director", 18, "500,000"),
];

export const rankName = (rank: number) => RANKS[Math.max(0, Math.min(RANKS.length - 1, rank))].name;

export const PASSWORD_RULE = "At least 8 characters, with a letter and a number.";
export const TOKEN_DAYS = 7;
export const MAX_TRIES = 5;
export const SESSION_DAYS = 14;

export const validNeoId = (v: string) => /^\d{3}-\d{7}$/.test(v);
export const validEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v);
export const strongPassword = (p: string) => p.length >= 8 && p.length <= 200 && /[A-Za-z]/.test(p) && /\d/.test(p);

/** People type the letter O as a zero. Accept both. */
export const normalizeTpId = (s: string) => String(s ?? "").trim().toUpperCase().replace(/\s/g, "").replace(/0W/, "OW");
export const validTpId = (v: string) => /^0\dOW\d{3}$/.test(v);

/** TeamPulse ID: a zero, the last digit of the year, OW and three digits. For example 06OW674 in 2026. */
export function makeTpId(year: number, random: () => number = Math.random) {
  const n = Math.floor(random() * 1000);
  return `0${String(year).slice(-1)}OW${String(n).padStart(3, "0")}`;
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

/** A volume figure for a table cell: the confirmed number, or the plan marked as planned, or a dash. */
export const pvText = (confirmed: number | null | undefined, plan: number | null | undefined): string =>
  confirmed != null ? confirmed.toLocaleString("en-US") : plan != null ? `${plan.toLocaleString("en-US")} planned` : "—";

export const MAX_BULK = 25;

/** Email addresses typed or pasted in one box, split on spaces, commas, semicolons and new lines. Duplicates are dropped. */
export function parseEmails(raw: string): { emails: string[]; bad: string[] } {
  const seen = new Set<string>();
  const emails: string[] = [], bad: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const e = part.trim().replace(/^<|>$/g, "").toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    (validEmail(e) ? emails : bad).push(e);
  }
  return { emails, bad };
}
