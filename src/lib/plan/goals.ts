// The 2027 growth plan: what the goals are, what to work on, and what each month asks. Pure: no database. Tested in goals.test.ts.
import { RANKS, rankName } from "../rules";

export const PLAN_YEAR = 2027;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export type MonthTarget = { personal?: number; team?: number; qpv?: number };
export type Goals = {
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
const FLAGS = ["fileRead", "targetsSaved"];

export const targetsDone = (g: Goals) => !!g.targetsSaved || g.yearReal !== undefined || g.yearOnline !== undefined;

/** True when the review can draw on the uploaded file, not only on section 3. */
export const planRead = (g: Goals) => g.fileRead ?? Object.keys(g).some((k) => !FLAGS.includes(k) && !(TARGETS as readonly string[]).includes(k));

/**
 * The goals after a new file is uploaded. Nothing from the old file stays behind. Section 3, once saved, is kept;
 * before that, what the new file says fills it in.
 */
export function afterUpload(old: Goals, read: Goals): Goals {
  const kept = Object.fromEntries(TARGETS.filter((k) => old[k] !== undefined).map((k) => [k, old[k]])) as Goals;
  const file: Goals = { ...read, fileRead: hasGoals(read) };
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

const n = (x: number) => x.toLocaleString("en-US");

export function analyze(g: Goals, name: string, rank: number): Advice {
  const strengths: string[] = [], work: string[] = [];
  const now = g.levelNow ?? rank, want = g.levelWant ?? now, e = effortFor(now);

  const read = planRead(g);
  if (!read) work.push("We could not read answers from your uploaded file, so this review covers only your section 3 targets. Upload the planner filled in with Adobe Acrobat Reader and your whole plan will be reviewed. A photo or a flattened copy cannot be read.");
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

  if (read) {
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

export type MonthPlan = {
  month: number; name: string; focus: string;
  personal: number; team?: number; qpv?: number;
  prospects: number; presentations: number; followups: number;
  tasks: string[];
};

const FOCUS = ["Build the habit: daily prospecting, follow-up and your first recruits", "Build the team: train new people and pick future leaders", "Build leaders: give them responsibility and coach them", "Duplicate and finish: let your leaders run activities, then review the year"];

/** QPV for a month with no number written: a straight climb from the 2026 average to the December goal. */
function ramp(g: Goals, month: number): number | undefined {
  if (g.goalQpv === undefined) return undefined;
  const from = Math.min(g.avgQpv ?? 100, g.goalQpv);
  return Math.round((from + ((g.goalQpv - from) * month) / 12) / 10) * 10;
}

/** What one month asks of this person. month is 1 to 12. Their own numbers come first; suggestions fill the gaps. */
export function monthPlan(g: Goals, rank: number, month: number): MonthPlan {
  const e = effortFor(g.levelNow ?? rank), own = g.months?.[month - 1] ?? {}, q = Math.floor((month - 1) / 3);
  const personal = own.personal ?? g.recruitsPerMonth ?? e.recruits;
  const want = g.levelWant ?? Math.min((g.levelNow ?? rank) + 1, RANKS.length - 1);
  const goalQpv = g.goalQpv ?? (RANKS[want].qpv || undefined);
  const qpv = own.qpv ?? ramp({ ...g, goalQpv }, month);
  const prospects = g.dailyProspects ? g.dailyProspects * WORK_DAYS : e.prospects;
  const followups = (g.dailyFollowups || 2) * WORK_DAYS;
  const people = g.develop?.length ? g.develop.slice(0, 6).join(", ") : "";
  const action = g.quarters?.[q];
  const tasks = [
    "Do your personal points early: at least 100 PPV this month.",
    `Recruit: bring in ${personal} new ${personal === 1 ? "person" : "people"} yourself${own.team ? `, and help your team bring in ${own.team}` : ""}.`,
    `Prospect ${prospects} new people and give ${e.presentations} presentations.`,
    `Follow up: go back to your prospects, about ${followups} follow-ups this month.`,
    people ? `Work with your downline: sit with ${people}.` : "Work with your downline. If you do not have one yet, your first recruit starts it.",
    "Duplicate: teach your team to prospect, present and follow up the way you do.",
    "Help people already in your team who are not yet distributors to place their first order and become distributors.",
    (g.quarterEarnings?.[q] ?? g.goalEarnings) != null ? `Focus on making money: every step this month should move you towards ₦${n((g.quarterEarnings?.[q] ?? g.goalEarnings)!)} a month${g.quarterEarnings?.[q] != null ? ` by the end of ${MONTH_NAMES[q * 3 + 2]}` : ""}. Earnings depend on your results.` : "Focus on making money: sell, serve your customers and count what you earn.",
  ];
  if (g.goalTeam) tasks.push(`Count your team at the end of the month. Your December target is ${n(g.goalTeam)} people.`);
  const money = [g.yearReal ? `₦${n(Math.round(g.yearReal / 12))} from your real-life business` : "", g.yearOnline ? `$${n(Math.round(g.yearOnline / 12))} online` : ""].filter(Boolean).join(" and ");
  if (money) tasks.push(`To reach your total for the year, aim for about ${money} this month.`);
  const title = RANKS[Math.min(want, RANKS.length - 1)];
  if (title.need) tasks.push(`Build towards ${title.name}: ${title.need}.`);
  if (action) tasks.push(`What you said you will do this quarter: ${action}`);
  return { month, name: MONTH_NAMES[month - 1], focus: FOCUS[q], personal, team: own.team, qpv, prospects, presentations: e.presentations, followups, tasks };
}
