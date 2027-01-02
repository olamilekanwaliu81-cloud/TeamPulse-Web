// One person's figures, taken from NeoLife's Sales Performance Report (the Export to Excel file).
// Pure: no database. Tested in report.test.ts.

export type Person = { title: string; status: string; pv: number; qpv: number; gpv: number };
export type Leg = Person & { name: string };
export type Figures = { month: string; name: string; me: Person; legs: Leg[] };

type Row = Person & { level: number; name: string; upline: string; id: string };

const QUALIFIED_QPV = 4000;
const digits = (s: string) => s.replace(/\D/g, "");
const num = (s: string) => Number(s.replace(/[,\s]/g, "")) || 0;
const DIRECTOR = /^(DIR|QDR|ED|SD|\d+RD|\d+DD)$/;
export const isDirector = (title: string) => DIRECTOR.test(title);

export function titleWords(code: string): string {
  const words: Record<string, string> = { DST: "Distributor", M: "Manager", SM: "Senior Manager", QSM: "Qualified Senior Manager", EM: "Executive Manager", QEM: "Qualified Executive Manager", DIR: "Director", QDR: "Qualified Director", ED: "Emerald Director", SD: "Sapphire Director" };
  const gem = /^(\d+)([RD])D$/.exec(code);
  return words[code] ?? (gem ? `${gem[1]} ${gem[2] === "R" ? "Ruby" : "Diamond"} Director` : code);
}

function readRows(rows: string[][]): Row[] {
  const head = rows.findIndex((r) => r.includes("First Name") && r.includes("QPV"));
  if (head < 0) throw new Error("This is not the Sales Performance Report. In NeoLife, open that report and press Export to Excel.");
  const at = (name: string) => rows[head].findIndex((h) => h.toLowerCase() === name.toLowerCase());
  // The exported file says "Upline QDR ID" where the screen says "Upline QDR".
  const upline = at("Upline QDR ID") >= 0 ? "Upline QDR ID" : "Upline QDR";
  const cols = ["Lvl", "First Name", "Last Name", upline, "Title", "Status", "PV", "QPV", "GPV", "ID"].map(at);
  if (cols.includes(-1)) throw new Error("Some columns are missing from that file. Export the report again without removing any column.");
  return rows.slice(head + 1).map((r) => {
    const [level, first, last, upline, title, status, pv, qpv, gpv, id] = cols.map((c) => r[c] ?? "");
    return { level: num(level), name: `${first} ${last}`.trim(), upline: digits(upline), title, status, pv: num(pv), qpv: num(qpv), gpv: num(gpv), id: digits(id) };
  }).filter((r) => r.id);
}

function find(rows: Row[], who: string): number {
  const id = digits(who);
  const words = who.toLowerCase().split(/[\s,]+/).filter((w) => w && !/^(mr|mrs|miss|dr|dir|pastor)\.?$/.test(w));
  const found = rows.flatMap((r, i) => {
    const name = r.name.toLowerCase().split(/\s+/);
    return (id.length >= 9 ? r.id === id : words.length > 0 && words.every((w) => name.includes(w))) ? [i] : [];
  });
  if (!found.length) throw new Error(`“${who}” is not in that report. Type their NeoLife ID, or their name as the report spells it. The report only lists people with sales that month.`);
  if (found.length > 1) throw new Error(`More than one person in the report matches “${who}”. Type their NeoLife ID.`);
  return found[0];
}

/** The person and their direct legs. The report lists each person's downline right under them, with a level number. */
export function figuresFor(table: string[][], who: string, month: string): Figures {
  const rows = readRows(table);
  const start = find(rows, who), me = rows[start];
  const qualified = new Set([...rows.map((r) => r.upline), ...rows.filter((r) => r.qpv >= QUALIFIED_QPV).map((r) => r.id)]);
  /** The Qualified Director whose group the people under this person belong to. */
  const groupUnder = (r: Row) => (qualified.has(r.id) ? r.id : r.upline);
  let chain = [me];
  const legs: Leg[] = [];
  for (const r of rows.slice(start + 1)) {
    if (r.level <= me.level) break;
    while (chain.length > 1 && chain[chain.length - 1].level >= r.level) chain.pop();
    // Levels skip people with no sales, so the nearest row above is a parent only if it is in the same group.
    let p = chain.length - 1;
    while (p > 0 && groupUnder(chain[p]) !== r.upline) p--;
    if (p === 0) legs.push({ name: r.name, title: r.title, status: r.status, pv: r.pv, qpv: r.qpv, gpv: r.gpv });
    chain = [...chain.slice(0, p + 1), r];
  }
  return { month, name: me.name, me: { title: me.title, status: me.status, pv: me.pv, qpv: me.qpv, gpv: me.gpv }, legs };
}

/** The person's QPV without the legs that have a Director title but have not reached 4,000 this month. */
export const ownGroup = (f: Figures) => f.me.qpv - f.legs.filter((l) => isDirector(l.title) && l.qpv < QUALIFIED_QPV).reduce((s, l) => s + l.qpv, 0);

const n = (x: number) => x.toLocaleString("en-US");

/** The figures as lines for the prompt. No names and no NeoLife IDs. */
export function figuresText(f: Figures): string {
  const directors = f.legs.filter((l) => isDirector(l.title)).sort((a, b) => b.gpv - a.gpv);
  const others = f.legs.filter((l) => !isDirector(l.title));
  const lines = [
    `This person: title ${titleWords(f.me.title)}, status ${titleWords(f.me.status)}, personal PV ${n(f.me.pv)}, QPV ${n(f.me.qpv)}, GPV ${n(f.me.gpv)}.`,
    ...directors.map((l, i) => `Direct leg ${String.fromCharCode(65 + (i % 26))}: ${titleWords(l.title)}, status ${titleWords(l.status)}, personal PV ${n(l.pv)}, QPV ${n(l.qpv)}, GPV ${n(l.gpv)}. ${l.qpv >= QUALIFIED_QPV
      ? "It reached 4,000 QPV, so its volume is not in this person's QPV."
      : `It is ${n(QUALIFIED_QPV - l.qpv)} short of 4,000 QPV, so its volume is still inside this person's QPV.`}`),
    others.length ? `Other direct legs with sales: ${others.length}, with ${n(others.reduce((s, l) => s + l.qpv, 0))} QPV together; the largest has ${n(Math.max(...others.map((l) => l.qpv)))}.` : "No other direct legs had sales.",
  ];
  if (isDirector(f.me.title)) lines.push(`Their QPV without the Director-titled legs: ${n(ownGroup(f))}. A leg that reaches 4,000 leaves their QPV, so this number has to reach 4,000 by itself.`);
  return `FIGURES FROM THE NEOLIFE SALES PERFORMANCE REPORT FOR ${f.month.toUpperCase()} (real figures; where the goal or my notes disagree, use these and say so in my notes)\n${lines.map((l) => `- ${l}`).join("\n")}`;
}
