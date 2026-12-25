import { db } from "../db";
import type { User } from "../users";
import { PLAN_YEAR, type Goals } from "./goals";

export type Plan = { userId: string; downloadedAt: Date | null; submittedAt: Date | null; fileName: string | null; data: Goals };
type Row = { user_id: string; downloaded_at: Date | null; submitted_at: Date | null; file_name: string | null; data: Goals };
const toPlan = (r: Row): Plan => ({ userId: r.user_id, downloadedAt: r.downloaded_at, submittedAt: r.submitted_at, fileName: r.file_name, data: r.data ?? {} });

export async function planOf(userId: string): Promise<Plan | null> {
  const rows = await db()<Row[]>`select user_id, downloaded_at, submitted_at, file_name, data from goal_plans where user_id = ${userId} and year = ${PLAN_YEAR}`;
  return rows[0] ? toPlan(rows[0]) : null;
}

export async function teamPlans(teamId: string): Promise<Map<string, Plan>> {
  const rows = await db()<Row[]>`select user_id, downloaded_at, submitted_at, file_name, data from goal_plans where team_id = ${teamId} and year = ${PLAN_YEAR}`;
  return new Map(rows.map((r) => [r.user_id, toPlan(r)]));
}

/** Notes the first download. */
export async function markDownloaded(u: User) {
  await db()`insert into goal_plans (user_id, team_id, year, downloaded_at) values (${u.id}, ${u.teamId}, ${PLAN_YEAR}, now())
    on conflict (user_id, year) do update set downloaded_at = coalesce(goal_plans.downloaded_at, now()), updated_at = now()`;
}

/** Saves an uploaded plan and the goals read from it. */
export async function savePlan(u: User, data: Goals, file: { name: string; type: string; bytes: Buffer }) {
  const json = db().json(data as never);
  await db()`insert into goal_plans (user_id, team_id, year, submitted_at, data, file_name, file_type, file)
    values (${u.id}, ${u.teamId}, ${PLAN_YEAR}, now(), ${json}, ${file.name}, ${file.type}, ${file.bytes})
    on conflict (user_id, year) do update set submitted_at = now(), updated_at = now(), data = excluded.data,
      file_name = excluded.file_name, file_type = excluded.file_type, file = excluded.file`;
}

/** Saves the targets typed on the page. This does not count as uploading the plan, so reminders carry on. */
export async function saveTargets(u: User, data: Goals) {
  await db()`insert into goal_plans (user_id, team_id, year, data) values (${u.id}, ${u.teamId}, ${PLAN_YEAR}, ${db().json(data as never)})
    on conflict (user_id, year) do update set data = excluded.data, updated_at = now()`;
}

export async function planFile(userId: string): Promise<{ name: string; type: string; bytes: Buffer } | null> {
  const rows = await db()<{ file_name: string; file_type: string; file: Buffer }[]>`
    select file_name, file_type, file from goal_plans where user_id = ${userId} and year = ${PLAN_YEAR} and file is not null`;
  return rows[0] ? { name: rows[0].file_name, type: rows[0].file_type, bytes: Buffer.from(rows[0].file) } : null;
}
