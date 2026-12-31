// The 2027 growth plan: what the goals are, what to work on, and what each month asks. Pure: no database. Tested in goals.test.ts.
import { RANKS, rankName } from "../rules";

export const PLAN_YEAR = 2027;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export type MonthTarget = { personal?: number; team?: number; qpv?: number };
/** What a freely written plan says, in the person's own words. */
export type Written = {
  daily: string[]; weekly: string[]; team: string[];
  monthly: { name: string; target: string }[];
  channels: { name: string; what: string; when: string }[];
  dated: { month: number; text: string }[];
  leaders: { month: number; counts: { name: string; n: number }[]; earnings?: number }[];
  quarterRows: { quarter: number; personal?: number; team?: number }[];
  statedPersonal?: [number, number]; statedTeam?: number; distractions?: string;
};

export type Goals = {
  written?: Written;
  /** Which version of the file reader produced these, so older uploads are read again. */
  readVersion?: number;
  levelNow?: number; levelWant?: number;
  why?: string; holdback?: string;
  avgEarnings?: number; avgQpv?: number;
  goalEarnings?: number; goalQpv?: number; goalTeam?: number;
  recruitsPerMonth?: number;
  dailyProspects?: number; dailyFollowups?: number; dailySupport?: number;
  develop?: string[];
  months?: MonthTarget[];
  quarters?: string[];
  channels?: number;
  spending?: number; savings?: number; business?: number; family?: number;
  commitment?: string; firstAction?: string;
  /** Totals for the whole year, typed on the page: the planner does not ask for them. Real life is in naira, online is in US dollars. */
  yearReal?: number; yearOnline?: number;
  recruitsLastYear?: number; teamRecruitsLastYear?: number;
  become?: string; stopHabits?: string[]; startHabits?: string[];
  leadersGoal?: string; dailyTime?: string; bigExpense?: string;
  /** Monthly earnings aimed for by March, June, September and December. */
  quarterEarnings?: (number | null)[];
  /** What the uploaded file itself says, kept so that it can be compared with section 3. */
  pdfLevelWant?: number; pdfTeam?: number;
  /** Whether the file uploaded last had answers we could read, and whether section 3 has been saved. */
  fileRead?: boolean; targetsSaved?: boolean;
};

/** The section 3 answers typed on the page. */
const TARGETS = ["levelNow", "levelWant", "goalTeam", "yearReal", "yearOnline", "targetsSaved"] as const;
const FLAGS = ["fileRead", "targetsSaved", "readVersion"];
export const READ_VERSION = 2;

export const targetsDone = (g: Goals) => !!g.targetsSaved || g.yearReal !== undefined || g.yearOnline !== undefined;

/** True when the review can draw on the uploaded file, not only on section 3. */
export const planRead = (g: Goals) => g.fileRead ?? Object.keys(g).some((k) => !FLAGS.includes(k) && !(TARGETS as readonly string[]).includes(k));

/**
 * The goals after a new file is uploaded. Nothing from the old file stays behind. Section 3, once saved, is kept;
 * before that, what the new file says fills it in.
 */
export function afterUpload(old: Goals, read: Goals): Goals {
  const kept = Object.fromEntries(TARGETS.filter((k) => old[k] !== undefined).map((k) => [k, old[k]])) as Goals;
  const file: Goals = { ...read, fileRead: hasGoals(read), readVersion: READ_VERSION };
  if (read.levelWant !== undefined) file.pdfLevelWant = read.levelWant;
  if (read.goalTeam !== undefined) file.pdfTeam = read.goalTeam;
  return targetsDone(old) ? { ...file, ...kept, targetsSaved: true } : { ...kept, ...file };
}

/** Suggested monthly effort by level, as printed in the planner. */
const EFFORT = [
  { prospects: 40, presentations: 8, recruits: 1, develop: 2 },
  { prospects: 60, presentations: 12, recruits: 1, develop: 3 },
  { prospects: 80, presentations: 16, recruits: 1, develop: 4 },
  { prospects: 100, presentations: 20, recruits: 2, develop: 4 },
  { prospects: 100, presentations: 20, recruits: 2, develop: 4 },
];
export const effortFor = (level: number) => EFFORT[Math.max(0, Math.min(EFFORT.length - 1, level))];

/** Days a month a person realistically works, used to turn a daily number into a monthly one. */
const WORK_DAYS = 26;

/** "₦30,000" → 30000, "120k" → 120000, "1 to 2" → 1. Nothing readable → undefined. */
export function num(v: unknown): number | undefined {
  const m = String(v ?? "").replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*([km](?![a-z]))?/i);
  if (!m) return undefined;
  const n = Math.round(Number(m[1]) * (m[2]?.toLowerCase() === "k" ? 1_000 : m[2]?.toLowerCase() === "m" ? 1_000_000 : 1));
  return Number.isFinite(n) && n <= 1_000_000_000 ? n : undefined;
}

/** A level written by hand, such as "snr manager" or "Executive". */
export function levelOf(v: unknown): number | undefined {
  const s = String(v ?? "").toLowerCase();
  // Ruby and Diamond come in five steps: "3 Ruby", "Ruby 3". With no number it is the first.
  const step = Number(s.match(/(?<!\d)[1-5](?!\d)/)?.[0] ?? 1);
  if (/diamond/.test(s)) return 11 + step;
  if (/ruby/.test(s)) return 6 + step;
  if (/sapph?ire/.test(s)) return 6;
  if (/emerald/.test(s)) return 5;
  if (/direct/.test(s)) return 4;
  if (/exec/.test(s)) return 3;
  if (/senior|snr|\bsr\b/.test(s)) return 2;
  if (/manag|mgr/.test(s)) return 1;
  if (/distrib/.test(s)) return 0;
  return undefined;
}

export const hasGoals = (g: Goals) => Object.entries(g).some(([k, v]) => !FLAGS.includes(k) && (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== ""));

export type Advice = { strengths: string[]; work: string[]; encouragement: string };

/** Emerald Director and above read and approve their own goals. The team leader can approve anyone's. */
export const SELF_APPROVE_RANK = 5;
export const canApprove = (me: { id: string; role: string; rank: number }, userId: string) => me.role === "admin" || (me.id === userId && me.rank >= SELF_APPROVE_RANK);

/** The headings a review is laid out under, in the order shown. The first pattern that matches claims a point. */
const HEADINGS: [title: string, order: number, test: RegExp][] = [
  ["Your reason and habits", 4, /^(You wrote down why|Write a clear reason|Your reason|You described who|Write who you|Habits you|Name the habits|Lessons you|You wrote that this held|Watch what takes|You wrote your commitment|Write your commitment|You looked back)/],
  ["Numbers to check", 5, /^(Check your|Quarter \d|Your leader numbers)/],
  ["Money", 1, /monthly earnings|^Money plan|^Save something/],
  ["Daily and weekly actions", 2, /daily|every day|each day|^You have weekly|activity targets|first action|^Follow-up|^Prospecting:/i],
  ["Your targets", 0, /target|level|people in your team|aiming for|Section 3|section 3|QPV|very big jump|Set your sights|needs more than|all four quarters|read your uploaded/],
  ["Your team and leaders", 3, /recruit|team|leader|develop|people|Duplication/i],
];

/** A review's points gathered under headings. Works on edited wording too: what fits nowhere goes under "Also". */
export function sections(points: string[]): { title: string; points: string[] }[] {
  const out = new Map<string, { order: number; points: string[] }>();
  for (const p of points) {
    const [title, order] = HEADINGS.find((h) => h[2].test(p)) ?? ["Also", 9];
    if (!out.has(title)) out.set(title, { order, points: [] });
    out.get(title)!.points.push(p.replace(/\.{4,}$/, "...").replace(/(?<!\.)\.\.$/, "."));
  }
  return [...out].sort((a, b) => a[1].order - b[1].order).map(([title, v]) => ({ title, points: v.points }));
}

const n = (x: number) => x.toLocaleString("en-US");

export function analyze(g: Goals, name: string, rank: number): Advice {
  const strengths: string[] = [], work: string[] = [];
  const now = g.levelNow ?? rank, want = g.levelWant ?? now, e = effortFor(now);

  const read = planRead(g);
  if (!read) work.push("We could not read your uploaded file, so this review covers only your section 3 targets. Upload a PDF with typed text (from Adobe Acrobat Reader, Google Docs or Word). A photo or a scan cannot be read.");
  if (g.pdfLevelWant !== undefined && g.levelWant !== undefined && g.pdfLevelWant !== g.levelWant)
    work.push(`Your file says ${rankName(g.pdfLevelWant)} and section 3 says ${rankName(g.levelWant)}. This review uses section 3: change it if the file is right.`);
  if (g.pdfTeam !== undefined && g.goalTeam !== undefined && g.pdfTeam !== g.goalTeam)
    work.push(`Your file says ${n(g.pdfTeam)} team members and section 3 says ${n(g.goalTeam)}. This review uses section 3: change it if the file is right.`);

  if (g.levelWant === undefined) work.push("Choose the level you want to reach by December 2027.");
  else if (want > now) strengths.push(`You have a clear target: ${rankName(want)} by December, from ${rankName(now)} today.`);
  else work.push(`Set your sights higher than where you are now. The next step is ${rankName(Math.min(now + 1, RANKS.length - 1))}.`);
  const asks = RANKS[Math.min(want, RANKS.length - 1)].need;
  if (want > now && asks) work.push(`${rankName(want)} needs more than your own volume: 4,000 QPV a month, plus ${asks}. Name the people you will build into Directors.`);
  if (want - now >= 3) work.push("That is a very big jump for one year. Keep it, and agree with your leader which level to reach by June.");

  if (g.goalTeam) strengths.push(`You want ${n(g.goalTeam)} people in your team by December.`);
  else work.push("Set the number of people you want in your team by December (section 3).");

  const year = [g.yearReal ? `₦${n(g.yearReal)} from your real-life business` : "", g.yearOnline ? `$${n(g.yearOnline)} online` : ""].filter(Boolean).join(" and ");
  if (year) strengths.push(`In ${PLAN_YEAR} you are aiming for ${year}.`);
  if (!g.yearReal) work.push("Section 3 has no total for your real-life business. Add it if you have one.");
  if (!g.yearOnline) work.push("Section 3 has no online total. Add it if you earn online.");

  if (read && g.written) reviewWritten(g, want, strengths, work);
  else if (read) {
    if (g.why && g.why.length >= 15) strengths.push("You wrote down why you are building. Read it on the days you do not feel like working.");
    else work.push("Write a clear reason for building this business. A strong reason keeps you going when it is hard.");

    const needQpv = RANKS[Math.min(want, RANKS.length - 1)].qpv;
    if (g.goalQpv === undefined) work.push("Set the monthly QPV you aim for in December.");
    else if (g.goalQpv < needQpv) work.push(`Your December QPV goal (${n(g.goalQpv)}) is below the ${n(needQpv)} that ${rankName(want)} needs. Raise it to at least ${n(needQpv)}.`);
    else strengths.push(`Your December QPV goal of ${n(g.goalQpv)} supports the level you want.`);

    const prospects = g.dailyProspects !== undefined ? g.dailyProspects * WORK_DAYS : undefined;
    if (prospects === undefined) work.push(`Decide how many new people you will speak to each day. About ${Math.ceil(e.prospects / WORK_DAYS)} a day gives the ${e.prospects} a month suggested for your level.`);
    else if (prospects < e.prospects) work.push(`Prospecting: ${g.dailyProspects} a day is about ${n(prospects)} a month. Your level suggests ${e.prospects}.`);
    else strengths.push(`Your daily prospecting number reaches the ${e.prospects} a month suggested for your level.`);

    if (!g.dailyFollowups) work.push("Follow-up: set a daily number. Most people join after you go back to them.");
    else strengths.push("You plan to follow up every day. That is where many people join.");

    if (g.recruitsPerMonth === undefined && !g.months?.some((m) => m.personal)) work.push(`Recruiting: set how many people you will bring in each month. Start with at least ${e.recruits}.`);
    else strengths.push("You have set a recruiting target.");

    const develop = g.develop?.length ?? 0;
    if (develop < e.develop) work.push(`Duplication: name at least ${e.develop} people you will develop (you named ${develop}). Teach them to prospect, present and follow up as you do.`);
    else strengths.push(`You named ${develop} people to develop. Duplication is how your business grows without you doing everything.`);

    if (!g.channels) work.push("Write where you will find new people, and the date you will start in each place.");
    // Naira and dollars are never added together.
    if (g.goalEarnings === undefined) { if (!year) work.push("Set the monthly earnings you are working towards. Making money is the point of the business, so name the figure."); }
    else if (g.avgEarnings !== undefined && g.goalEarnings > g.avgEarnings) strengths.push(`You aim to grow your monthly earnings from ₦${n(g.avgEarnings)} to ₦${n(g.goalEarnings)}.`);

    const planned = (g.spending ?? 0) + (g.savings ?? 0) + (g.business ?? 0) + (g.family ?? 0);
    if (planned && g.avgEarnings !== undefined && planned > g.avgEarnings)
      work.push(`Money plan: you plan ₦${n(planned)} a month but earned about ₦${n(g.avgEarnings)}. Spend from money you really have, and do not borrow to make volume.`);
    if (planned && !g.savings) work.push("Save something every month, even a small amount.");
    if (!g.commitment) work.push("Write your commitment in your own words and tell your leader.");

    const q = (x: string) => `"${x.length > 90 ? x.slice(0, 90).trimEnd() + "..." : x}"`;
    if (g.recruitsLastYear !== undefined || g.teamRecruitsLastYear !== undefined)
      strengths.push(`You looked back honestly: in 2026 you recruited ${n(g.recruitsLastYear ?? 0)} yourself and your team recruited ${n(g.teamRecruitsLastYear ?? 0)}.`);
    if (g.holdback) work.push(`You wrote that this held you back: ${q(g.holdback)}. Agree with your leader one thing you will do about it.`);
    if (g.become) strengths.push(`You described who you must become: ${q(g.become)}.`);
    else work.push("Write who you must become in 2027: the habits, skills and character.");
    if (g.startHabits?.length) strengths.push(`Habits you will start: ${g.startHabits.join(", ")}.`);
    else work.push("Name the habits you will start.");
    if (g.stopHabits?.length) strengths.push(`Habits you will stop: ${g.stopHabits.join(", ")}.`);
    if (g.leadersGoal) strengths.push(`Your leaders goal: ${q(g.leadersGoal)}.`);
    else work.push("Write how many leaders you will develop, and to what levels.");
    if (g.dailyTime) strengths.push(`You fixed a daily business time: ${q(g.dailyTime)}.`);
    else work.push("Fix a daily time for your business.");
    if (!g.quarters || g.quarters.filter(Boolean).length < 4) work.push(`Write what you will do in all four quarters (${g.quarters?.filter(Boolean).length ?? 0} of 4 written).`);
    const filled = g.months?.filter((m) => m.personal !== undefined || m.team !== undefined || m.qpv !== undefined).length ?? 0;
    if (filled < 12) work.push(`Fill the monthly targets table (${filled} of 12 months written). Empty months show a suggestion below.`);
    const planned12 = g.months?.reduce((t, m) => t + (m.personal ?? 0) + (m.team ?? 0), 0) ?? 0;
    if (g.goalTeam && planned12 && planned12 < g.goalTeam)
      work.push(`Your monthly boxes add up to ${n(planned12)} new ${planned12 === 1 ? "person" : "people"}, and you want ${n(g.goalTeam)} in your team. Check that the people you already have make up the difference, or raise your monthly numbers.`);
    if (g.firstAction) strengths.push(`Your first action: ${q(g.firstAction)}. Do it now if you have not.`);
    else work.push("Write the first action you will take within 24 hours.");
  }

  const first = name.trim().split(/\s+/)[0];
  const encouragement = work.length <= 2
    ? `${first}, this is a serious plan. Now work it every week. 2027 can be your year.`
    : `${first}, writing your goals is the first win. Fix one thing on this list each week and keep moving. 2027 can be your year.`;
  return { strengths, work, encouragement };
}

/** What a letter calls the areas a review found wanting, by the heading they fall under. */
const AREAS: Record<string, string> = {
  "Your targets": "clear targets", "Money": "income generation", "Daily and weekly actions": "consistency",
  "Your team and leaders": "personal sponsoring, leadership development and duplication", "Your reason and habits": "your habits",
};

/**
 * The leader's own letter to a member, drafted from their rank and goal for the leader to change before sending.
 * The first line is the greeting. It claims no achievement beyond the rank on record.
 */
export function leaderLetter(g: Goals, name: string, rank: number, leader: { name: string; rank: number }): string {
  const now = g.levelNow ?? rank, want = g.levelWant ?? now;
  const still = "I believe there is still much more you can achieve personally and with your team.";
  const reached = now >= 4 ? `Becoming ${rankName(now)} is a significant achievement. It shows that you have the capacity to build and develop leaders. However, ${still}`
    : now >= 1 ? `Reaching ${rankName(now)} is a real achievement. It shows that you can grow this business. However, ${still}`
    : "You are at the start of your journey, and what you build in 2027 can change a great deal for you.";
  const aims = [want > now ? `reach ${rankName(want)}` : "", g.goalTeam ? `have ${n(g.goalTeam)} people in your team` : ""].filter(Boolean).join(" and ");
  const found = [...new Set(sections(analyze(g, name, rank).work).map((s) => AREAS[s.title]).filter(Boolean))];
  const areas = found.length ? found.join(", ") : "personal sponsoring, income generation, team production, leadership development, duplication or consistency";
  return [
    `Dear ${name.trim()},`,
    "As we prepare for 2027, I want you to reflect on your business, how far you have come and what you are still capable of achieving.",
    reached,
    `I have looked at your goal for 2027.${aims ? ` You want to ${aims}.` : ""} I want you to be intentional about making it work. Take time to identify what has been limiting your personal and team growth. From your plan, look especially at: ${areas}. Develop a practical plan to address these areas. If your goal needs adjusting after this, adjust it and upload it again.`,
    "Work closely with me and your overall team leader. Be open to guidance, communicate your challenges and be intentional about implementing what you learn.",
    "Regardless of what you have achieved in the past, continue to build your personal business, develop new leaders and strengthen your existing team.",
    "I believe in you and what you can achieve. But it is equally important that you believe in yourself and translate that belief into consistent action.",
    "The business is working, and I believe there is still much more you can achieve through it when you put in the necessary work.",
    "Let 2027 be a year of renewed commitment, greater productivity and significant progress in your business.",
    "I look forward to seeing what you will achieve.",
    `${leader.name.trim()}\n${rankName(leader.rank)}`,
  ].join("\n\n");
}

const list = (items: { name: string; n: number }[]) => items.filter((x) => x.n > 0).map((x) => `${n(x.n)} ${x.name}`).join(", ");
const short = (x: string, max = 160) => (x.length > max ? x.slice(0, max).trimEnd() + "..." : x);

/** The review of a freely written plan: what it already has, what is missing, and numbers that do not agree. */
function reviewWritten(g: Goals, want: number, strengths: string[], work: string[]) {
  const w = g.written!, months = g.months ?? [];
  const sum = (k: "personal" | "team", from = 0, to = 12) => months.slice(from, to).reduce((t, m) => t + (m[k] ?? 0), 0);
  const written = months.filter((m) => m.personal !== undefined || m.qpv !== undefined).length;
  if (written) strengths.push(`You set targets for ${written} months: ${n(sum("personal"))} personal and ${n(sum("team"))} team recruits in the year.`);
  else work.push("Write a target for every month: personal recruits, team recruits and QPV.");
  if (g.avgEarnings !== undefined && g.goalEarnings !== undefined)
    strengths.push(`You aim to grow your monthly earnings from ₦${n(g.avgEarnings)} to ₦${n(g.goalEarnings)}.`);
  if (w.daily.length) strengths.push(`You fixed daily actions: ${short(w.daily.join("; "))}.`);
  else work.push("Write what you will do every day: how many new people you speak to and follow up.");
  if (w.weekly.length) strengths.push(`You have weekly actions: ${short(w.weekly.join("; "))}.`);
  if (w.monthly.length) strengths.push("You set monthly activity targets, so you can measure yourself.");
  if (w.channels.length) strengths.push(`You named ${w.channels.length} places to find new people.`);
  else work.push("Write where you will find new people, and the date you will start in each place.");
  if (g.why) strengths.push(`Your reason: "${short(g.why)}". Read it on the days you do not feel like working.`);
  if (g.startHabits?.length) strengths.push(`Lessons you are taking into ${PLAN_YEAR}: ${short(g.startHabits.join("; "))}.`);
  if (g.holdback) work.push(`You wrote that this held you back: "${short(g.holdback)}". Agree with your leader one thing you will do about it.`);
  if (w.distractions) work.push(`Watch what takes your focus: ${short(w.distractions)}. Decide now what you will do when it comes.`);
  if (g.commitment) strengths.push("You wrote your commitment. Keep it where you will see it.");

  if (w.statedTeam !== undefined && written && sum("team") !== w.statedTeam)
    work.push(`Check your team recruits: you wrote ${n(w.statedTeam)} for the year, but your months add up to ${n(sum("team"))}.`);
  if (w.statedPersonal && written && (sum("personal") < w.statedPersonal[0] || sum("personal") > w.statedPersonal[1]))
    work.push(`Check your personal recruits: you wrote ${w.statedPersonal.join(" to ")} for the year, but your months add up to ${n(sum("personal"))}.`);
  for (const q of w.quarterRows) for (const k of ["personal", "team"] as const) {
    const total = sum(k, (q.quarter - 1) * 3, q.quarter * 3);
    if (written && q[k] !== undefined && q[k] !== total)
      work.push(`Quarter ${q.quarter}: the ${k} recruits row says ${n(q[k]!)}, but its three months add up to ${n(total)}.`);
  }
  const rows = [...w.leaders].sort((a, b) => a.month - b.month);
  for (let i = 1; i < rows.length; i++) for (const c of rows[i].counts) {
    const before = rows[i - 1].counts.find((x) => x.name === c.name)?.n ?? 0;
    if (c.n < before) work.push(`Your leader numbers are running totals, but ${c.name} drop from ${n(before)} in ${MONTH_NAMES[rows[i - 1].month - 1]} to ${n(c.n)} in ${MONTH_NAMES[rows[i].month - 1]}.`);
  }
  const need = RANKS[Math.min(want, RANKS.length - 1)].qpv;
  if (g.goalQpv !== undefined && g.goalQpv < need) work.push(`Your December QPV (${n(g.goalQpv)}) is below the ${n(need)} that ${rankName(want)} needs.`);
}

/** The goal month people are in: a new one starts on the 15th, so 15 January opens February. 0 = before the plan year's January. */
export function goalMonth(today: string): number {
  const [y, m, d] = today.split("-").map(Number);
  const month = d >= 15 ? m + 1 : m;
  if (y === PLAN_YEAR - 1) return month === 13 ? 1 : 0;
  return y === PLAN_YEAR && month <= 12 ? month : 0;
}

/** The day a month's goal goes out: the 15th of the month before. The first, January, goes on 30 December. */
export const sendDay = (month: number): string => (month === 1 ? `${PLAN_YEAR - 1}-12-30` : new Date(Date.UTC(PLAN_YEAR, month - 2, 15)).toISOString().slice(0, 10));

/** The month whose goal the leader should be reminded to approve today, or 0: before January's send day, and before each 15th. */
export function approvalDue(today: string): number {
  if (today >= `${PLAN_YEAR - 1}-12-29` && today < `${PLAN_YEAR}-01-13`) return today <= sendDay(1) ? 1 : 0;
  const d = Number(today.slice(8, 10)), current = goalMonth(today);
  if (!current || d < 13 || d > 15) return 0;
  const month = d < 15 ? current + 1 : current;
  return month >= 2 && month <= 12 ? month : 0;
}

/** What a member says happened in a month. */
export type Report = { personal?: number; team?: number; qpv?: number; prospects?: number; done?: string; missed?: string };
export type Targets = { personal?: number; team?: number; qpv?: number };

export type MonthPlan = {
  month: number; name: string; focus: string;
  personal: number; team?: number; qpv?: number;
  prospects: number; presentations: number; followups: number;
  tasks: string[];
  /** The month broken into four weeks. */
  weeks: string[];
  /** What was carried over or changed because of last month's report. */
  changes: string[];
  /** A few words of encouragement drawn from their own target and reason. */
  motivation?: string;
};

const FOCUS = ["Build the habit: daily prospecting, follow-up and your first recruits", "Build the team: train new people and pick future leaders", "Build leaders: give them responsibility and coach them", "Duplicate and finish: let your leaders run activities, then review the year"];

/** QPV for a month with no number written: a straight climb from the 2026 average to the December goal. */
function ramp(g: Goals, month: number): number | undefined {
  if (g.goalQpv === undefined) return undefined;
  const from = Math.min(g.avgQpv ?? 100, g.goalQpv);
  return Math.round((from + ((g.goalQpv - from) * month) / 12) / 10) * 10;
}

function targetsFor(g: Goals, rank: number, month: number): Targets & { personal: number } {
  const e = effortFor(g.levelNow ?? rank), own = g.months?.[month - 1] ?? {};
  const want = g.levelWant ?? Math.min((g.levelNow ?? rank) + 1, RANKS.length - 1);
  return {
    personal: own.personal ?? g.recruitsPerMonth ?? e.recruits,
    team: own.team,
    qpv: own.qpv ?? ramp({ ...g, goalQpv: g.goalQpv ?? (RANKS[want].qpv || undefined) }, month),
  };
}

const startMonth = (when: string) => {
  if (/once|after|when/i.test(when)) return 13;
  const i = MONTH_NAMES.findIndex((m) => new RegExp(m, "i").test(when));
  return i < 0 ? 1 : i + 1;
};

/**
 * What one month asks of this person. month is 1 to 12. What they wrote comes first; suggestions fill the gaps and say
 * so. `last` is what they reported for the month before: a shortfall is carried forward in smaller steps.
 */
export function monthPlan(g: Goals, rank: number, month: number, last?: Report & { target?: Targets }): MonthPlan {
  const e = effortFor(g.levelNow ?? rank), q = Math.floor((month - 1) / 3), w = g.written;
  const base = targetsFor(g, rank, month);
  let { personal, team, qpv } = base;
  const changes: string[] = [];
  if (last && month > 1) {
    const before = last.target ?? targetsFor(g, rank, month - 1), prev = MONTH_NAMES[month - 2];
    // Half of what was missed comes into this month; the rest follows if it is still missing.
    for (const k of ["personal", "team"] as const) {
      const target = before[k], got = last[k];
      if (target === undefined || got === undefined || got >= target) continue;
      const extra = Math.ceil((target - got) / 2);
      if (k === "personal") personal += extra; else team = (team ?? 0) + extra;
      changes.push(`${prev}: ${n(got)} of ${n(target)} ${k} recruits. ${n(extra)} added to this month.`);
    }
    if (before.qpv !== undefined && last.qpv !== undefined && last.qpv < before.qpv && qpv !== undefined && qpv > last.qpv) {
      const step = Math.round((last.qpv + qpv) / 2 / 10) * 10;
      changes.push(`${prev}: ${n(last.qpv)} of ${n(before.qpv)} QPV. This month's step is ${n(step)} on the way to ${n(qpv)}.`);
      qpv = step;
    }
    if (!changes.length) changes.push(`${prev} is on track. Keep the same rhythm.`);
  }

  const prospects = g.dailyProspects ? g.dailyProspects * WORK_DAYS : num(w?.monthly.find((x) => /prospect/i.test(x.name))?.target) ?? e.prospects;
  const presentations = num(w?.monthly.find((x) => /presentation/i.test(x.name))?.target) ?? e.presentations;
  const followups = (g.dailyFollowups || 2) * WORK_DAYS;
  const action = g.quarters?.[q]?.replace(/\s+/g, " ").trim();
  const people = g.develop?.length ? g.develop.slice(0, 6).join(", ") : "";

  const tasks = ["Do your personal points early: at least 100 PPV this month."];
  const recruits = personal ? `bring in ${personal} new ${personal === 1 ? "person" : "people"} yourself` : "no personal recruits are planned";
  const own = g.months?.[month - 1] ?? {};
  const suggested = (mine: unknown) => (mine === undefined && !last ? " (suggested: your plan has no number for this month)" : "");
  tasks.push(`Recruiting: ${recruits}${team ? `, and help your team bring in ${n(team)}` : ""}${suggested(own.personal ?? g.recruitsPerMonth)}.`);
  if (qpv) tasks.push(`Reach ${n(qpv)} QPV this month${suggested(own.qpv)}.`);
  for (const d of w?.dated.filter((x) => x.month === month) ?? []) tasks.push(`You promised for this month: ${d.text}`);
  if (w?.monthly.length) tasks.push(`Your activity targets: ${w.monthly.map((x) => `${x.name.toLowerCase()} ${x.target}`).join("; ")}.`);
  else tasks.push(`Prospect ${prospects} new people and give ${presentations} presentations${g.dailyProspects ? "" : " (suggested for your level)"}.`);
  if (w?.daily.length) tasks.push(`Every day: ${w.daily.join("; ")}.`);
  if (w?.weekly.length) tasks.push(`Every week: ${w.weekly.join("; ")}.`);
  if (!w?.daily.length) tasks.push(`Follow up: go back to your prospects, about ${followups} follow-ups this month.`);
  const open = w?.channels.filter((c) => startMonth(c.when) <= month) ?? [];
  if (open.length) tasks.push(`Find new people through: ${open.map((c) => c.name.toLowerCase()).join(", ")}.`);
  for (const c of w?.channels.filter((c) => startMonth(c.when) === month && /from|by/i.test(c.when)) ?? []) tasks.push(`Start this month: ${c.name} (${short(c.what, 120)}).`);
  if (w?.team.length) {
    const i = ((month - 1) * 2) % w.team.length;
    tasks.push(`Build your team: ${[...new Set([w.team[i], w.team[(i + 1) % w.team.length]])].join("; ")}.`);
  } else tasks.push(people ? `Work with your downline: sit with ${people}.` : "Work with your downline. If you do not have one yet, your first recruit starts it.");
  tasks.push("Duplicate: teach your team to prospect, present and follow up the way you do.");
  tasks.push("Help people already in your team who are not yet distributors to place their first order and become distributors.");
  const leader = [...(w?.leaders ?? [])].sort((a, b) => a.month - b.month).find((x) => x.month >= month);
  if (leader && list(leader.counts)) tasks.push(`By the end of ${MONTH_NAMES[leader.month - 1]} you want: ${list(leader.counts)}${leader.earnings ? `, and ₦${n(leader.earnings)} a month` : ""}.`);
  const earn = g.quarterEarnings?.[q] ?? (leader?.earnings ? undefined : g.goalEarnings);
  const by = g.quarterEarnings?.[q] != null ? ` by the end of ${MONTH_NAMES[q * 3 + 2]}` : "";
  if (earn != null) tasks.push(`Focus on making money: every step this month should move you towards ₦${n(earn)} a month${by}. Earnings depend on your results.`);
  else tasks.push("Focus on making money: sell, serve your customers and count what you earn.");
  const money = [g.yearReal ? `₦${n(Math.round(g.yearReal / 12))} from your real-life business` : "", g.yearOnline ? `$${n(Math.round(g.yearOnline / 12))} online` : ""].filter(Boolean).join(" and ");
  if (money) tasks.push(`To reach your total for the year, aim for about ${money} this month.`);
  if (g.goalTeam) tasks.push(`Count your team at the end of the month. Your December target is ${n(g.goalTeam)} people.`);
  const want = g.levelWant;
  const title = want === undefined ? undefined : RANKS[Math.min(want, RANKS.length - 1)];
  if (title?.need) tasks.push(`Build towards ${title.name}: ${title.need}.`);
  if (action) tasks.push(`What you said you will do this quarter: ${short(action, 300)}`);
  if (last?.missed) tasks.push(`You said this was hard: "${short(last.missed)}". ${helpFor(last.missed)}`);

  const each = (x: number) => Math.ceil(x / 4);
  const weeks = [1, 2, 3, 4].map((i) => {
    const bits = [`speak to about ${each(prospects)} new people`, `give ${each(presentations)} presentations`];
    if (qpv) bits.push(`be at ${n(Math.round((qpv * i) / 4 / 10) * 10)} QPV by the end of the week`);
    const first = i === 1 ? "Do your PPV and write your prospect list; " : i === 4 ? "Close every open follow-up and record your results; " : "";
    return `Week ${i}: ${first}${bits.join(", ")}.`;
  });
  return { month, name: MONTH_NAMES[month - 1], focus: FOCUS[q], personal, team, qpv, prospects, presentations, followups, tasks, weeks, changes, motivation: motivate(g) };
}

export function motivate(g: Goals): string {
  const aim = g.levelWant !== undefined ? `You are building towards ${rankName(g.levelWant)}.` : "You have set your goal for the year.";
  return g.why ? `${aim} Remember why: "${short(g.why)}". This month is one real step closer.` : `${aim} This month is one real step closer. Start today.`;
}

/** One practical next step for the difficulty a member described. */
export function helpFor(text: string): string {
  if (/post?p?on|procr?asti|delay|later|wait/i.test(text)) return "This month, do the first action of the day before you check your phone, and tell your leader when it is done.";
  if (/money|fund|financ|transport|capital/i.test(text)) return "Plan your PPV and transport at the start of the month, and do not borrow to make volume. Talk to your leader early.";
  if (/time|busy|work|school|job/i.test(text)) return "Fix one short slot each day for this business and protect it.";
  if (/no result|reject|said no|tired|discourag|give up/i.test(text)) return "Count the actions you control, not only the results, and follow up with everyone once more.";
  if (/family|health|sick/i.test(text)) return "Set a smaller daily number you can keep, and keep it every day.";
  if (/prospect|recruit|downline|invite|talk/i.test(text)) return "Go out with your leader or sponsor twice this month and practise your invitation.";
  return "Agree one small step about it with your leader this week.";
}
