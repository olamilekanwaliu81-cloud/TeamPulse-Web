// Every email about the yearly plan. goal_mail makes sure each one goes out once.
import { db } from "../db";
import { appUrl, notDelivered, sendMail } from "../mail";
import { esc } from "../emails";
import { firstName } from "../rules";
import { realToday } from "../clock";
import { parseDay, dmyDay, ymd, type Day } from "../checkins";
import { toUser, type User, type UserRow } from "../users";
import { PLAN_YEAR, analyze, monthPlan, type Goals } from "./goals";

/** Days the member is given to upload the plan after first downloading it. */
export const DUE_DAYS = 2;

const addDay = (d: Day, days: number): Day => {
  const { y, m, d: day } = parseDay(d);
  return ymd(y, m, day + days);
};
export const dueDay = (downloadedAt: Date): Day => addDay(realToday(downloadedAt), DUE_DAYS);
const daysSince = (from: Date, today: Day) => Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(realToday(from) + "T12:00:00Z")) / 86_400_000);

/** Claims the right to send, sends, and gives the claim back if it did not go out so that it is tried again tomorrow. */
async function sendOnce(u: User, kind: string, subject: string, html: string, ctaLabel: string): Promise<boolean> {
  const claim = await db()`insert into goal_mail (user_id, year, kind) values (${u.id}, ${PLAN_YEAR}, ${kind}) on conflict do nothing returning user_id`;
  if (!claim.length) return false;
  const result = await sendMail({ to: u.email, name: u.name, teamId: u.teamId, subject, html: `<p>Hi ${esc(firstName(u.name))},</p>${html}`, ctaLabel, ctaUrl: `${appUrl()}/plan` });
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

export const sendSaved = (u: User, goals: Goals) => {
  const a = analyze(goals, u.name, u.rank);
  const list = (items: string[]) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return sendOnce(u, "saved", `Your ${PLAN_YEAR} goals are saved`,
    `<p>Your goals are saved on your account.</p>${a.strengths.length ? `<p><b>What is good</b></p>${list(a.strengths)}` : ""}${a.work.length ? `<p><b>Work on these</b></p>${list(a.work)}` : ""}<p>${esc(a.encouragement)}</p>`, "See my plan");
};

async function sendMonth(u: User, goals: Goals, month: number) {
  const p = monthPlan(goals, u.rank, month);
  const targets = [`${p.personal} personal recruit${p.personal === 1 ? "" : "s"}`, p.team ? `${p.team} team recruits` : "", p.qpv ? `${p.qpv.toLocaleString("en-US")} QPV` : ""].filter(Boolean).join(" · ");
  return sendOnce(u, `m${String(month).padStart(2, "0")}`, `Your goal for ${p.name} ${PLAN_YEAR}`,
    `<p><b>This is your goal for ${p.name}:</b> ${esc(targets)}</p><p><i>${esc(p.focus)}.</i></p>
     <ul>${p.tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><p>You can do this. Start today.</p>`, "See my 2027 plan");
}

/**
 * Part of the daily job. Reminds people who downloaded and have not uploaded, and during the plan year sends each
 * person who uploaded their plan for the current month. Safe to run twice.
 */
export async function runPlanJob(today: Day): Promise<{ reminders: number; monthly: number }> {
  const rows = await db()<(UserRow & { downloaded_at: Date | null; submitted_at: Date | null; data: Goals })[]>`
    select u.*, p.downloaded_at, p.submitted_at, p.data from goal_plans p join users u on u.id = p.user_id
    where p.year = ${PLAN_YEAR} and u.status = 'active'`;
  const { y, m } = parseDay(today);
  let reminders = 0, monthly = 0;
  for (const r of rows) {
    const u = toUser(r);
    let sent = false;
    if (!r.submitted_at && r.downloaded_at) {
      const since = daysSince(r.downloaded_at, today);
      const i = since - 1;
      if (i >= 0 && i < REMINDERS.length && (sent = await sendOnce(u, `r${since}`, REMINDERS[i][0], REMINDERS[i][1], "Upload my plan"))) reminders++;
    } else if (r.submitted_at && y === PLAN_YEAR) {
      if ((sent = await sendMonth(u, r.data, m + 1))) monthly++;
    }
    if (sent && process.env.RESEND_API_KEY) await new Promise((done) => setTimeout(done, 600)); // stay under Resend's rate limit
  }
  return { reminders, monthly };
}
