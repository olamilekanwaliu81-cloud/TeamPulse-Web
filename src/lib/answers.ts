import { cache } from "react";
import { db } from "./db";
import { CI, KEYS, parseDay, type Day, type Key } from "./checkins";

export type Answer = { occ: string; key: Key; month: Day; answers: Record<string, unknown>; answeredAt: Date };

type Row = { occ: string; key: Key; month: Date | string; answers: Record<string, unknown>; answered_at: Date; user_id: string };
const monthText = (m: Date | string) => (typeof m === "string" ? m.slice(0, 10) : `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-01`);
const toAnswer = (r: Row): Answer => ({ occ: r.occ, key: r.key, month: monthText(r.month), answers: r.answers, answeredAt: r.answered_at });

export async function answersOf(userId: string): Promise<Answer[]> {
  const rows = await db()<Row[]>`select occ, key, month::text as month, answers, answered_at, user_id from checkin_answers where user_id = ${userId} order by month desc, key`;
  return rows.map(toAnswer);
}

/** Answers of many people for the given occurrence ids. Returned as person -> set of answered occurrences. */
export const answeredSets = (teamId: string, occs: string[]) => answeredSetsOnce(teamId, occs.join(","));
const answeredSetsOnce = cache(async (teamId: string, joined: string): Promise<Map<string, Set<string>>> => {
  const occs = joined ? joined.split(",") : [];
  const out = new Map<string, Set<string>>();
  if (!occs.length) return out;
  const rows = await db()<{ user_id: string; occ: string }[]>`select user_id, occ from checkin_answers where team_id = ${teamId} and occ in ${db()(occs)}`;
  for (const r of rows) (out.get(r.user_id) ?? out.set(r.user_id, new Set()).get(r.user_id)!).add(r.occ);
  return out;
});

export const teamAnswers = cache(async (teamId: string, key: Key, fromMonth: Day): Promise<(Answer & { userId: string })[]> => {
  const rows = await db()<Row[]>`select occ, key, month::text as month, answers, answered_at, user_id from checkin_answers
    where team_id = ${teamId} and key = ${key} and month >= ${fromMonth}`;
  return rows.map((r) => ({ ...toAnswer(r), userId: r.user_id }));
});

/** Everyone's answers for one month, for the team leader's month view and the team PDF. */
export async function teamMonthAnswers(teamId: string, month: Day): Promise<(Answer & { userId: string })[]> {
  const rows = await db()<Row[]>`select occ, key, month::text as month, answers, answered_at, user_id from checkin_answers
    where team_id = ${teamId} and month = ${month}`;
  return rows.map((r) => ({ ...toAnswer(r), userId: r.user_id }));
}

/** Several kinds of answer for one month in ONE query (a page used to ask once per kind). */
export async function teamAnswersMany(teamId: string, keys: readonly Key[], fromMonth: Day): Promise<(Answer & { userId: string })[]> {
  const rows = await db()<Row[]>`select occ, key, month::text as month, answers, answered_at, user_id from checkin_answers
    where team_id = ${teamId} and key in ${db()(keys as Key[])} and month >= ${fromMonth}`;
  return rows.map((r) => ({ ...toAnswer(r), userId: r.user_id }));
}

export async function saveAnswer(userId: string, teamId: string, occ: string, key: Key, month: Day, answers: Record<string, unknown>) {
  await db()`insert into checkin_answers (user_id, team_id, occ, key, month, answers)
             values (${userId}, ${teamId}, ${occ}, ${key}, ${month}, ${db().json(answers as never)})
             on conflict (user_id, occ) do update set answers = excluded.answers, updated_at = now()`;
}

/** What a member said on the 14th they would do this month. It is a plan, not a result. */
export async function pledgeOf(userId: string, month: Day): Promise<{ ppv: number | null; qpv: number | null }> {
  const r = await db()<{ answers: Record<string, unknown> }[]>`select answers from checkin_answers where user_id = ${userId} and key = 'ppv' and month = ${month}`;
  const a = r[0]?.answers;
  return { ppv: typeof a?.ppv === "number" ? a.ppv : null, qpv: typeof a?.qpv === "number" ? a.qpv : null };
}

/** Money that has been reported as on its way, with the date it lands, from earn answers. */
export function dropOf(a: Answer): { amount: number; date: Day } | null {
  if (a.key !== "earn") return null;
  const drop = Number(a.answers.drop ?? 0), clears = a.answers.clears;
  return drop > 0 && typeof clears === "string" ? { amount: drop, date: clears } : null;
}

export const titleOf = (k: Key) => CI[k].title;
export const monthIndex = (m: Day) => { const { y, m: mm } = parseDay(m); return y * 12 + mm; };
export { KEYS };

const usd = (n: unknown) => (typeof n === "number" ? "$" + Math.round(n).toLocaleString("en-US") : "—");
/** One line that says what an answer was. Used on member pages. */
export function summarize(a: Answer): string {
  const x = a.answers;
  switch (a.key) {
    case "earn": return `Made ${x.earn === "none" ? "nothing yet" : usd(x.earn)} · ${x.orders ?? 0} active orders · ${x.delivered ?? 0} delivered${Number(x.drop) > 0 ? ` · ${usd(x.drop)} dropping on ${x.clears}` : ""}`;
    case "ppv": return `Plans ${x.ppv} PPV · ${x.qpv} QPV (not done yet)`;
    case "ppvdone": case "qpvdone": {
      const w = a.key === "ppvdone" ? "PPV" : "QPV", n = Number(x.actual), p = typeof x.planned === "number" ? x.planned : null;
      return x.done ? `Confirmed: did the ${n} ${w}${p == null ? "" : " planned"}` : `Did ${n} ${w}${p == null ? "" : ` instead of the ${p} planned`}`;
    }
    case "plan": return `${Array.isArray(x.goals) ? (x.goals as string[][]).map((g) => `${g[0]} ${g[1]}`).join("; ") : ""}${x.signups ? ` · sign ${x.signups}` : ""} · aiming for ${x.target}`;
    case "paid": return x.paid ? "Paid the monthly responsibility" : "Has not paid the monthly responsibility";
    case "signup": return `${x.su === "yes" ? `Signed ${x.count}` : "No sign-ups"} · step-ups ${Array.isArray(x.steps) ? (x.steps as number[]).join("/") : "0/0/0/0"} · tools ${x.tools}`;
  }
}
