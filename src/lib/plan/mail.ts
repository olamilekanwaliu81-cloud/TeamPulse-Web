// Every email about the yearly plan. goal_mail makes sure each one goes out once.
import { db } from "../db";
import { appUrl, notDelivered, sendMail } from "../mail";
import { esc } from "../emails";
import { firstName } from "../rules";
import { realToday } from "../clock";
import { parseDay, dmyDay, ymd, type Day } from "../checkins";
import { toUser, type User, type UserRow } from "../users";
import { MONTH_NAMES, PLAN_YEAR, approvalDue, canApprove, goalMonth, sections, sendDay, type Goals } from "./goals";
import { markSent, teamMonthRows, waiting, type MonthBody, type ReviewBody } from "./months";

/** Days the member is given to upload the plan after first downloading it. */
export const DUE_DAYS = 2;

const addDay = (d: Day, days: number): Day => {
  const { y, m, d: day } = parseDay(d);
  return ymd(y, m, day + days);
};
export const dueDay = (downloadedAt: Date): Day => addDay(realToday(downloadedAt), DUE_DAYS);
const daysSince = (from: Date, today: Day) => Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(realToday(from) + "T12:00:00Z")) / 86_400_000);

/** Claims the right to send, sends, and gives the claim back if it did not go out so that it is tried again tomorrow. */
async function sendOnce(u: User, kind: string, subject: string, html: string, ctaLabel: string, path = "/plan"): Promise<boolean> {
  const claim = await db()`insert into goal_mail (user_id, year, kind) values (${u.id}, ${PLAN_YEAR}, ${kind}) on conflict do nothing returning user_id`;
  if (!claim.length) return false;
  const result = await sendMail({ to: u.email, name: u.name, teamId: u.teamId, subject, html: `<p>Hi ${esc(firstName(u.name))},</p>${html}`, ctaLabel, ctaUrl: `${appUrl()}${path}` });
  if (!notDelivered(result.status)) return true;
  await db()`delete from goal_mail where user_id = ${u.id} and year = ${PLAN_YEAR} and kind = ${kind}`;
  return false;
}

export const sendStarted = (u: User, downloadedAt: Date) => sendOnce(u, "started", `Your ${PLAN_YEAR} plan: you have downloaded it`,
  `<p>Well done for taking the first step. You have downloaded your ${PLAN_YEAR} growth plan.</p>
   <p><b>Fill it in and upload it back within ${DUE_DAYS} days, by ${esc(dmyDay(dueDay(downloadedAt)))}.</b></p>
   <ol><li>Read the "How to fill" guide.</li><li>Fill the planner with your own true numbers.</li><li>Open TeamPulse, choose "${PLAN_YEAR} Plan" and upload it.</li></ol>`, "Upload my plan");

/** Reminders on the four days after the download. */
const REMINDERS: [subject: string, body: string][] = [
  [`Your ${PLAN_YEAR} plan: keep it safe on TeamPulse`, "<p>Have you started your plan? Upload it as soon as you finish, so it is kept safe on your account.</p>"],
  [`Your ${PLAN_YEAR} plan is due today`, "<p>Today is the day to upload your filled plan. It only takes a minute.</p>"],
  [`Reminder: upload your ${PLAN_YEAR} goals`, "<p>Your plan has not been uploaded yet. Please upload the PDF you filled, or a clear photo of it.</p>"],
  [`Last reminder: your ${PLAN_YEAR} goals`, "<p>This is the last reminder about your plan. Upload your filled PDF, or a clear photo of it, today, so your monthly plan can be made for you.</p>"],
];

export const sendSaved = (u: User) => sendOnce(u, "saved", `Your ${PLAN_YEAR} goals are saved`,
  `<p>Your plan has arrived and is saved on your account.</p><p>${canApprove(u, u.id) ? "Read your review and your monthly goal on TeamPulse, then approve them yourself." : "The breakdown of your goal will be sent to you by email, and you will see it on TeamPulse."}</p>`, "See my plan");

const items = (list: string[]) => `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
const note = (x?: string) => (x ? `<p><b>Note:</b> ${esc(x)}</p>` : "");
const part = (title: string, points: string[]) => (points.length ? `<h2 style="font-size:17px;margin:22px 0 6px">${title}</h2>${sections(points).map((s) => `<p style="margin:14px 0 4px"><b>${esc(s.title)}</b></p>${items(s.points)}`).join("")}` : "");

/** Sends an approved review (month 0) or monthly goal, and records that it went. */
export async function sendApproved(u: User, month: number, body: ReviewBody | MonthBody): Promise<boolean> {
  let subject: string, html: string;
  let greeting = `<p>Hi ${esc(firstName(u.name))},</p>`;
  if (month === 0) {
    const a = body as ReviewBody;
    subject = `Your ${PLAN_YEAR} goal review`;
    // The leader's letter carries its own greeting.
    if (a.letter) greeting = a.letter.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
    html = `${note(a.note)}${part("What is good", a.strengths)}${part("Areas to work on", a.work)}<p style="margin-top:22px">${esc(a.encouragement)}</p>`;
  } else {
    const p = body as MonthBody;
    const targets = [`${p.personal} personal recruit${p.personal === 1 ? "" : "s"}`, p.team ? `${p.team} team recruits` : "", p.qpv ? `${p.qpv.toLocaleString("en-US")} QPV` : ""].filter(Boolean).join(" · ");
    subject = `Your goal for ${p.name} ${PLAN_YEAR}`;
    html = `${note(p.note)}<p><b>This is your goal for ${p.name}:</b> ${esc(targets)}</p><p><i>${esc(p.focus)}.</i></p>
      ${p.motivation ? `<p>${esc(p.motivation)}</p>` : ""}
      ${p.changes.length ? `<p><b>Adjusted after your report</b></p>${items(p.changes)}` : ""}<p><b>What to do</b></p>${items(p.tasks)}<p><b>Week by week</b></p>${items(p.weeks)}<p>You can do this. Start today.</p>`;
  }
  // Approving again is allowed (a new upload, or a correction), so this is not limited to once.
  const result = await sendMail({ to: u.email, name: u.name, teamId: u.teamId, subject, html: `${greeting}${html}`, ctaLabel: "Open my 2027 plan", ctaUrl: `${appUrl()}/plan` });
  if (notDelivered(result.status)) return false;
  await markSent(u.id, month);
  return true;
}

const pause = async () => { if (process.env.RESEND_API_KEY) await new Promise((done) => setTimeout(done, 600)); }; // Resend's rate limit

/**
 * Part of the daily job. Reminds people who downloaded and have not uploaded; sends approved goals on their day;
 * on the 10th asks members how the month went; before each send day tells leaders what waits for approval. Safe to run twice.
 */
export async function runPlanJob(today: Day): Promise<{ reminders: number; monthly: number; asked: number; leaders: number }> {
  const rows = await db()<(UserRow & { downloaded_at: Date | null; submitted_at: Date | null; data: Goals })[]>`
    select u.*, p.downloaded_at, p.submitted_at, p.data from goal_plans p join users u on u.id = p.user_id
    where p.year = ${PLAN_YEAR} and u.status = 'active'`;
  const { d } = parseDay(today);
  const current = goalMonth(today);
  let reminders = 0, monthly = 0, asked = 0, leaders = 0;
  const teams = new Map<string, Awaited<ReturnType<typeof teamMonthRows>>>();
  const pending = new Map<string, number>(), own: User[] = [];
  for (const r of rows) {
    const u = toUser(r);
    if (!r.submitted_at) {
      const since = r.downloaded_at ? daysSince(r.downloaded_at, today) : 0;
      if (since >= 1 && since <= REMINDERS.length && (await sendOnce(u, `r${since}`, REMINDERS[since - 1][0], REMINDERS[since - 1][1], "Upload my plan"))) { reminders++; await pause(); }
      continue;
    }
    if (!teams.has(u.teamId)) teams.set(u.teamId, await teamMonthRows(u.teamId));
    const mine = teams.get(u.teamId)!.get(u.id);
    for (const row of mine?.values() ?? []) {
      if (!row.body || !row.approvedAt || row.sentAt || (row.month > 0 && today < sendDay(row.month))) continue;
      if (await sendApproved(u, row.month, row.body)) { monthly++; await pause(); }
    }
    if (current && d >= 10 && d < 15 && mine?.get(current)?.sentAt && !mine.get(current)?.report
      && (await sendOnce(u, `ask${current}`, `How did ${MONTH_NAMES[current - 1]} go?`,
        `<p>Tell us what you achieved in ${MONTH_NAMES[current - 1]} and what you did not. Your next monthly goal is adjusted from your answer, so please send it before the 13th.</p>`, "Send my report"))) { asked++; await pause(); }
    const next = approvalDue(today);
    if (next && (waiting(mine?.get(next), r.submitted_at) || waiting(mine?.get(0), r.submitted_at))) {
      if (u.role !== "admin" && canApprove(u, u.id)) own.push(u);
      else pending.set(u.teamId, (pending.get(u.teamId) ?? 0) + 1);
    }
  }
  const month = approvalDue(today);
  if (month) {
    for (const [teamId, count] of pending) {
      const [boss] = await db()<UserRow[]>`select * from users where team_id = ${teamId} and role = 'admin' and status = 'active' limit 1`;
      if (boss && (await sendOnce(toUser(boss), `lead${month}`, `${MONTH_NAMES[month - 1]} goals are ready for your approval`,
        `<p>${count} ${count === 1 ? "person is" : "people are"} waiting. Check each one and approve it, so it reaches them on ${month === 1 ? "30 December" : "the 15th"}.</p>`, "Review and approve", "/plan/approve"))) { leaders++; await pause(); }
    }
  }
  if (month) {
    for (const u of own) {
      if (await sendOnce(u, `lead${month}`, `Your ${MONTH_NAMES[month - 1]} goal is ready for your approval`,
        `<p>Read it, change anything you like and approve it, so it reaches you on ${month === 1 ? "30 December" : "the 15th"}.</p>`, "Review and approve", "/plan/approve")) { leaders++; await pause(); }
    }
  }
  return { reminders, monthly, asked, leaders };
}
