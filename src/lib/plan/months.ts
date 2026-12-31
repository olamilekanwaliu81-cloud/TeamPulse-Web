// What has been approved, sent and reported for each goal month. Also re-reads older uploads with the newer reader.
import { db } from "../db";
import type { User } from "../users";
import { PLAN_YEAR, READ_VERSION, afterUpload, analyze, monthPlan, type Advice, type Goals, type MonthPlan, type Report } from "./goals";
import { goalsFromPdf } from "./read";
import { planFile, saveTargets, type Plan } from "./store";

export type ReviewBody = Advice & { note?: string; letter?: string };
export type MonthBody = MonthPlan & { note?: string };
export type MonthRow = { userId: string; month: number; body: ReviewBody | MonthBody | null; approvedAt: Date | null; sentAt: Date | null; report: Report | null; reportedAt: Date | null };
type Row = { user_id: string; month: number; body: ReviewBody | MonthBody | null; approved_at: Date | null; sent_at: Date | null; report: Report | null; reported_at: Date | null };
const toRow = (r: Row): MonthRow => ({ userId: r.user_id, month: r.month, body: r.body, approvedAt: r.approved_at, sentAt: r.sent_at, report: r.report, reportedAt: r.reported_at });

export async function monthsOf(userId: string): Promise<Map<number, MonthRow>> {
  const rows = await db()<Row[]>`select user_id, month, body, approved_at, sent_at, report, reported_at from goal_months where user_id = ${userId} and year = ${PLAN_YEAR}`;
  return new Map(rows.map((r) => [r.month, toRow(r)]));
}

export async function teamMonthRows(teamId: string): Promise<Map<string, Map<number, MonthRow>>> {
  const rows = await db()<Row[]>`select user_id, month, body, approved_at, sent_at, report, reported_at from goal_months where team_id = ${teamId} and year = ${PLAN_YEAR}`;
  const out = new Map<string, Map<number, MonthRow>>();
  for (const r of rows) {
    if (!out.has(r.user_id)) out.set(r.user_id, new Map());
    out.get(r.user_id)!.set(r.month, toRow(r));
  }
  return out;
}

export async function saveApproved(u: User, month: number, body: ReviewBody | MonthBody) {
  await db()`insert into goal_months (user_id, team_id, year, month, body, approved_at) values (${u.id}, ${u.teamId}, ${PLAN_YEAR}, ${month}, ${db().json(body as never)}, now())
    on conflict (user_id, year, month) do update set body = excluded.body, approved_at = now(), sent_at = null`;
}

export async function markSent(userId: string, month: number) {
  await db()`update goal_months set sent_at = now() where user_id = ${userId} and year = ${PLAN_YEAR} and month = ${month}`;
}

export async function saveReport(u: User, month: number, report: Report) {
  await db()`insert into goal_months (user_id, team_id, year, month, report, reported_at) values (${u.id}, ${u.teamId}, ${PLAN_YEAR}, ${month}, ${db().json(report as never)}, now())
    on conflict (user_id, year, month) do update set report = excluded.report, reported_at = now()`;
}

/** A file uploaded before the reader could handle it is read again, once. */
export async function ensureRead(u: User, plan: Plan): Promise<Plan> {
  if (!plan.submittedAt || plan.data.readVersion === READ_VERSION) return plan;
  const file = await planFile(u.id);
  if (!file) return plan;
  const read = file.type === "application/pdf" ? await goalsFromPdf(file.bytes) : {};
  const data: Goals = afterUpload(plan.data, read);
  await saveTargets(u, data);
  return { ...plan, data };
}

/** The draft for one month, using what the member reported for the month before. */
export function draftMonth(u: User, goals: Goals, rows: Map<number, MonthRow> | undefined, month: number): MonthBody {
  const before = rows?.get(month - 1);
  const sent = before?.body && "month" in before.body ? before.body : undefined;
  const last = before?.report ? { ...before.report, target: sent && { personal: sent.personal, team: sent.team, qpv: sent.qpv } } : undefined;
  return monthPlan(goals, u.rank, month, last);
}

export const draftReview = (u: User, goals: Goals): ReviewBody => analyze(goals, u.name, u.rank);

/** True when this still needs the leader: never approved, or the member uploaded a new file since. */
export const waiting = (row: MonthRow | undefined, submittedAt: Date) => !row?.approvedAt || row.approvedAt < submittedAt;
