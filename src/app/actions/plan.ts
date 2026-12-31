"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { afterUpload, canApprove, goalMonth, levelOf, num, sendDay, targetsDone, type Goals, type Report, hasGoals } from "@/lib/plan/goals";
import { goalsFromPdf } from "@/lib/plan/read";
import { planOf, savePlan, saveTargets } from "@/lib/plan/store";
import { sendApproved, sendSaved } from "@/lib/plan/mail";
import { draftMonth, monthsOf, saveApproved, saveReport, type MonthBody, type ReviewBody } from "@/lib/plan/months";
import { teamMembers } from "@/lib/users";
import { firstName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import type { FormState } from "./auth";

const MAX_BYTES = 4 * 1024 * 1024;

/** The real type of the file, from its first bytes. The name and the browser's label are not trusted. */
function typeOf(b: Buffer): string | null {
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  return null;
}

export async function uploadPlan(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireUser();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose your filled plan first." };
  if (file.size > MAX_BYTES) return { error: "That file is larger than 4 MB. Save it again as a smaller PDF, or take a smaller photo." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = typeOf(bytes);
  if (!type) return { error: "Upload a PDF, or a JPG or PNG photo." };
  const read = type === "application/pdf" ? await goalsFromPdf(bytes) : {};
  const data = afterUpload((await planOf(u.id))?.data ?? {}, read);
  await savePlan(u, data, { name: file.name.slice(-120), type, bytes });
  after(() => sendSaved(u));
  revalidatePath("/plan");
  const next = !targetsDone(data) ? "Now check section 3 and save your targets." : canApprove(u, u.id) ? "You can now review and approve it." : "The breakdown of your goal will be sent to you.";
  return { ok: hasGoals(read) ? `Saved. Your answers were read from the file. ${next}` : `Your file is saved, but we found no answers we could read in it. ${next}` };
}

export async function saveGoals(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireUser();
  const text = (k: string) => String(f.get(k) ?? "").trim().slice(0, 40) || undefined;
  const typed: Goals = {
    levelNow: levelOf(text("levelNow")), levelWant: levelOf(text("levelWant")),
    goalTeam: num(text("goalTeam")), yearReal: num(text("yearReal")), yearOnline: num(text("yearOnline")),
  };
  if (typed.levelWant === undefined) return { error: "Choose the status you want by December 2027." };
  const plan = await planOf(u.id);
  const data: Goals = { ...plan?.data, ...typed, targetsSaved: true };
  await saveTargets(u, data);
  revalidatePath("/plan");
  return { ok: plan?.submittedAt ? "Your targets are saved." : "Your targets are saved. Remember to upload your filled plan too." };
}

export async function sendReport(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireUser();
  const month = Number(f.get("month"));
  const current = goalMonth(realToday());
  if (!current || !Number.isInteger(month) || month < 1 || month > 12 || month > current || month < current - 1) return { error: "That month is not open for a report." };
  const count = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v ? num(v) : undefined; };
  const words = (k: string) => String(f.get(k) ?? "").trim().slice(0, 600) || undefined;
  const report: Report = { personal: count("personal"), team: count("team"), qpv: count("qpv"), prospects: count("prospects"), done: words("done"), missed: words("missed") };
  if (report.personal === undefined || report.qpv === undefined) return { error: "Enter at least your personal recruits and your QPV (0 is fine)." };
  await saveReport(u, month, report);
  revalidatePath("/plan");
  return { ok: "Thank you. Your next monthly goal will be adjusted from this." };
}

export async function approvePlan(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  const u = (await teamMembers(me.teamId)).find((x) => x.id === String(f.get("user")));
  const month = Number(f.get("month"));
  if (u && !canApprove(me, u.id)) return { error: "You cannot approve this plan." };
  if (!u || u.status === "inactive" || !Number.isInteger(month) || month < 0 || month > 12) return { error: "That plan could not be found." };
  const plan = await planOf(u.id);
  if (!plan?.submittedAt) return { error: "This person has not uploaded a plan." };
  const lines = (k: string) => String(f.get(k) ?? "").split("\n").map((x) => x.trim().slice(0, 600)).filter(Boolean).slice(0, 30);
  const note = String(f.get("note") ?? "").trim().slice(0, 600) || undefined;
  let body: ReviewBody | MonthBody;
  if (month === 0) {
    const letter = String(f.get("letter") ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 5000) || undefined;
    body = { letter, strengths: lines("strengths"), work: lines("work"), encouragement: String(f.get("encouragement") ?? "").trim().slice(0, 600), note };
  } else {
    const draft = draftMonth(u, plan.data, await monthsOf(u.id), month);
    const count = (k: string, was: number | undefined) => { const v = String(f.get(k) ?? "").trim(); return v ? (num(v) ?? was) : undefined; };
    body = { ...draft, personal: count("personal", draft.personal) ?? 0, team: count("team", draft.team), qpv: count("qpv", draft.qpv), tasks: lines("tasks"), weeks: lines("weeks"), note };
  }
  await saveApproved(u, month, body);
  revalidatePath("/plan/approve");
  revalidatePath("/plan");
  if (month > 0 && realToday() < sendDay(month)) return { ok: `Approved. It goes to ${u.id === me.id ? "you" : firstName(u.name)} on ${month === 1 ? "30 December" : "the 15th"}.` };
  return (await sendApproved(u, month, body)) ? { ok: `Approved and sent to ${u.id === me.id ? "your email" : firstName(u.name)}.` } : { ok: "Approved. The email did not go out; the daily job will try again tomorrow." };
}
