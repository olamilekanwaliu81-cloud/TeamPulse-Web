// Reads the boxes of a filled planner. The planner's boxes are named f1 to f221, in page order.
import { PDFDocument, PDFTextField } from "pdf-lib";
import { hasGoals, levelOf, num, type Goals } from "./goals";
import { linesFromPdf } from "./lines";
import { goalsFromLines } from "./text";

/** The planner's typed boxes first. A file without them (a Google Docs or Word export) is read as ordinary text. */
export async function goalsFromPdf(bytes: Uint8Array): Promise<Goals> {
  const boxes = await goalsFromBoxes(bytes);
  if (hasGoals(boxes)) return boxes;
  return goalsFromLines(await linesFromPdf(bytes));
}

async function goalsFromBoxes(bytes: Uint8Array): Promise<Goals> {
  let fields: Map<number, string>;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    fields = new Map();
    for (const f of doc.getForm().getFields()) {
      const m = /^f(\d+)$/.exec(f.getName());
      if (!m || !(f instanceof PDFTextField)) continue;
      let v = "";
      try { v = (f.getText() ?? "").trim(); } catch { /* a box this library cannot read is treated as empty */ }
      if (v) fields.set(Number(m[1]), v.slice(0, 600));
    }
  } catch {
    return {}; // not a PDF we can open: the member types the goals instead
  }
  return goalsFromFields(fields);
}

export function goalsFromFields(f: Map<number, string>): Goals {
  const s = (i: number) => f.get(i);
  const x = (i: number) => num(f.get(i));
  const g: Goals = {
    levelNow: levelOf(s(2)), levelWant: levelOf(s(3)) ?? levelOf(s(21)),
    avgEarnings: x(7), avgQpv: x(8), holdback: s(12), why: s(13),
    goalEarnings: x(22), goalQpv: x(23), goalTeam: x(24),
    dailyProspects: x(185), dailyFollowups: x(186), dailySupport: x(187),
    spending: x(213), savings: x(214), business: x(215), family: x(216),
    commitment: s(218), firstAction: s(221),
    recruitsLastYear: x(9), teamRecruitsLastYear: x(10), become: s(14), leadersGoal: s(25), dailyTime: s(184), bigExpense: s(217),
  };
  const list = (ids: number[]) => ids.map((i) => s(i)).filter((v): v is string => !!v);
  const stop = list([15, 17, 19]), start = list([16, 18, 20]);
  if (stop.length) g.stopHabits = stop;
  if (start.length) g.startHabits = start;
  const earnings = [111, 117, 123, 129].map((i) => x(i) ?? null);
  if (earnings.some((v) => v !== null)) g.quarterEarnings = earnings;
  // Part 4: five boxes per row (personal, team, QPV, actual recruits, actual QPV), three months then a total.
  const months = Array.from({ length: 12 }, (_, m) => {
    const start = 26 + (m + Math.floor(m / 3)) * 5;
    return { personal: x(start), team: x(start + 1), qpv: x(start + 2) };
  });
  if (months.some((m) => m.personal !== undefined || m.team !== undefined || m.qpv !== undefined)) g.months = months;
  const quarters = [132, 135, 138, 141].map((i) => s(i) ?? "");
  if (quarters.some(Boolean)) g.quarters = quarters;
  const develop = [142, 147, 152, 157, 162, 167].map((i) => s(i)).filter((v): v is string => !!v && !/^(no|none|nil)\b|\d{4}/i.test(v));
  if (develop.length) g.develop = develop;
  const channels = [172, 174, 176, 178, 180, 182].filter((i) => s(i)).length;
  if (channels) g.channels = channels;
  return Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) as Goals;
}
