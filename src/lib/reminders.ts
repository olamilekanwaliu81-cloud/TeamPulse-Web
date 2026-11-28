import { db } from "./db";
import { appUrl, notDelivered, sendMail, type MailResult } from "./mail";
import { esc } from "./emails";
import { firstName } from "./rules";
import { CI, KEYS, confirmCopy, dmyDay, isConfirm, stateOf, type Day, type Occ } from "./checkins";
import { pledgeOf } from "./answers";
import { toUser, type UserRow } from "./users";

async function once(userId: string, occ: string, kind: string): Promise<boolean> {
  const r = await db()`insert into checkin_mail (user_id, occ, kind) values (${userId}, ${occ}, ${kind}) on conflict do nothing returning user_id`;
  return r.length === 1;
}

async function mailAbout(u: { name: string; email: string; id: string; teamId?: string }, o: Occ, kind: "open" | "last" | "nudge", today: Day, leaderName?: string): Promise<MailResult> {
  const c = CI[o.key];
  // The 28th questions repeat the number the member planned, so the question is personal.
  const own = isConfirm(o.key) ? confirmCopy(o.key, (await pledgeOf(u.id, o.month))[o.key === "ppvdone" ? "ppv" : "qpv"]) : null;
  const body = own?.body ?? c.body;
  const lead = kind === "open" ? body
    : kind === "last" ? `Today is the last day to answer: ${body}`
    : `${leaderName ?? "Your team leader"} is waiting for your answer. ${body}`;
  void today;
  return sendMail({
    to: u.email, name: u.name, teamId: u.teamId,
    subject: own ? (kind === "open" ? own.subject : kind === "last" ? `Last day: ${own.subject}` : `Reminder: ${own.subject}`)
      : kind === "open" ? `${c.title}: your check-in is open` : kind === "last" ? `Last day: ${c.title}` : `Reminder: ${c.title}`,
    html: `<p>Hi ${esc(firstName(u.name))}, ${esc(lead)}</p><p>It takes about two minutes. You can answer until ${esc(dmyDay(o.close))}.</p>`,
    ctaLabel: "Answer now", ctaUrl: `${appUrl()}/checkins?key=${o.key}`,
  });
}

/**
 * The daily job. For every active member and every question that is open today and unanswered:
 * one email when it opens, and one on its last day. Safe to run twice: nothing is sent twice.
 */
export async function runDailyJob(today: Day): Promise<{ opened: number; last: number }> {
  const members = (await db()<UserRow[]>`select * from users where role = 'member' and status = 'active'`).map(toUser);
  let opened = 0, last = 0;
  for (const k of KEYS) {
    const s = stateOf(k, today);
    if (s.state !== "open") continue;
    const o = s.occ;
    const done = new Set((await db()<{ user_id: string }[]>`select user_id from checkin_answers where occ = ${o.id}`).map((r) => r.user_id));
    for (const m of members) {
      if (done.has(m.id)) continue;
      if (await once(m.id, o.id, "open")) { await mailAbout(m, o, "open", today); opened++; }
      if (today === o.close && (await once(m.id, o.id, "last"))) { await mailAbout(m, o, "last", today); last++; }
    }
  }
  return { opened, last };
}

/** What a nudge did: reminders sent now, ones already sent today, ones that did not go out (with the last reason). */
export type Nudge = { sent: number; already: number; failed: number; failure?: MailResult };

/** The note in checkin_mail that a leader reminded someone on this day. */
export const nudgeKind = (today: Day) => `nudge:${today}`;

/** A team leader nudges one member about everything open and unanswered. At most once a day per question. */
export async function nudge(member: { id: string; name: string; email: string; teamId?: string }, today: Day, leaderName: string): Promise<Nudge> {
  const out: Nudge = { sent: 0, already: 0, failed: 0 };
  const kind = nudgeKind(today);
  for (const k of KEYS) {
    const s = stateOf(k, today);
    if (s.state !== "open") continue;
    const answered = (await db()`select 1 from checkin_answers where user_id = ${member.id} and occ = ${s.occ.id}`).length > 0;
    if (answered) continue;
    if (!(await once(member.id, s.occ.id, kind))) { out.already++; continue; }
    const result = await mailAbout(member, s.occ, "nudge", today, leaderName);
    if (!notDelivered(result.status)) { out.sent++; continue; }
    // It did not go out, so forget that we tried: the leader can press Remind again today.
    await db()`delete from checkin_mail where user_id = ${member.id} and occ = ${s.occ.id} and kind = ${kind}`;
    out.failed++;
    out.failure = result;
  }
  return out;
}
