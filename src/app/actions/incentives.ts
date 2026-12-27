"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { logAudit, teamMembers } from "@/lib/users";
import { appUrl, mailProblem, notDelivered, sendMail } from "@/lib/mail";
import { BOOK, incentiveEmail, offerOpen, sentKind } from "@/lib/incentives";
import { RANKS, firstName, rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import { esc } from "@/lib/emails";
import type { FormState } from "./auth";

const rankOf = (f: FormData) => {
  const r = Number(f.get("rank"));
  return f.get("rank") !== null && Number.isInteger(r) && r >= 0 && r < RANKS.length ? r : null;
};
const closed = `These offers ended on ${BOOK.endsText}. Nothing was sent.`;

async function send(to: { name: string; email: string; teamId: string; role: string }, rank: number, test: boolean) {
  const m = incentiveEmail(rank);
  return sendMail({ to: to.email, name: to.name, teamId: to.teamId, subject: test ? `Test: ${m.subject}` : m.subject, html: `<p>Hi ${esc(firstName(to.name))},</p>${m.html}`, ctaLabel: "Open TeamPulse", ctaUrl: `${appUrl()}${to.role === "admin" ? "/incentives" : "/home"}` });
}

/** The leader records their own title. */
export async function setMyTitle(_: FormState, f: FormData): Promise<FormState> {
  const leader = await requireAdmin();
  const rank = rankOf(f);
  if (rank === null) return { error: "Choose a title." };
  await db()`update users set rank = ${rank} where id = ${leader.id}`;
  await logAudit(leader.teamId, leader.id, "leader.title_set", { from: leader.rank, to: rank });
  revalidatePath("/", "layout");
  return { ok: `Saved: ${rankName(rank)}.` };
}

/** The leader sends one title's email to their own address, to read it in their inbox first. */
export async function testIncentive(_: FormState, f: FormData): Promise<FormState> {
  const leader = await requireAdmin();
  const rank = rankOf(f);
  if (rank === null) return { error: "Choose a title." };
  if (!offerOpen(realToday())) return { error: closed };
  const sent = await send(leader, rank, true);
  if (notDelivered(sent.status)) return { error: `Not sent. ${mailProblem(sent.status, sent.error)}` };
  return { ok: `Test sent to ${leader.email}.` };
}

/** The leader approves one title's email: each active person with that title, the leader included, gets it once. */
export async function sendIncentive(_: FormState, f: FormData): Promise<FormState> {
  const leader = await requireAdmin();
  const rank = rankOf(f);
  if (rank === null) return { error: "Choose a title." };
  if (!offerOpen(realToday())) return { error: closed };
  const people = (await teamMembers(leader.teamId)).filter((m) => m.status === "active" && m.rank === rank);
  const kind = sentKind(rank);
  let sent = 0, already = 0, failed = 0;
  for (const m of people) {
    // goal_mail is the once-only guard: claim first, give the claim back if the email did not go out.
    const claim = await db()`insert into goal_mail (user_id, year, kind) values (${m.id}, ${BOOK.year}, ${kind}) on conflict do nothing returning user_id`;
    if (!claim.length) { already++; continue; }
    const result = await send(m, rank, false);
    if (notDelivered(result.status)) {
      failed++;
      await db()`delete from goal_mail where user_id = ${m.id} and year = ${BOOK.year} and kind = ${kind}`;
    } else sent++;
    if (process.env.RESEND_API_KEY) await new Promise((done) => setTimeout(done, 600)); // stay under Resend's rate limit
  }
  await logAudit(leader.teamId, leader.id, "incentive.sent", { rank, sent, failed });
  revalidatePath("/incentives");
  const summary = `${sent} sent to ${rankName(rank)}${already ? `, ${already} already had it` : ""}.`;
  return failed ? { error: `${summary} ${failed} did not go out: press again to retry.` } : { ok: summary };
}
