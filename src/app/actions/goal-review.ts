"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { logAudit, teamMembers } from "@/lib/users";
import { RANKS, firstName, validEmail } from "@/lib/rules";
import { mailProblem, notDelivered, sendMail } from "@/lib/mail";
import { PLAN_YEAR } from "@/lib/plan/goals";
import { typeOf } from "@/lib/plan/file-type";
import { linesFromPdf } from "@/lib/plan/lines";
import { MAX_GOAL, letterHtml, readAnswer } from "@/lib/plan/prompt";
import { figuresFor, type Figures } from "@/lib/plan/report";
import { sheetRows } from "@/lib/plan/xlsx";
import { addReview, markLetterSent, removeReview, reviewById, saveAnswer, saveFigures, saveLetter } from "@/lib/plan/reviews";
import type { FormState } from "./auth";

const MAX_BYTES = 4 * 1024 * 1024;
const words = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
/** A title chosen in the form; undefined when "not chosen". */
const rank = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return /^\d+$/.test(v) && Number(v) < RANKS.length ? Number(v) : undefined;
};

export async function addGoal(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const userId = words(f, "user", 60);
  const member = userId ? (await teamMembers(me.teamId)).find((m) => m.id === userId) : undefined;
  if (userId && !member) return { error: "That person could not be found." };
  const name = member?.name ?? words(f, "name", 120);
  if (!name) return { error: "Choose a team member, or type the person's name." };
  const email = member?.email ?? (words(f, "email", 200) || null);
  if (email && !validEmail(email)) return { error: "Check the email address." };
  const rankNow = rank(f, "rankNow") ?? member?.rank;
  if (rankNow === undefined) return { error: "Choose the title they have now." };

  const file = f.get("file"), typed = words(f, "text", MAX_GOAL);
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && !typed) return { error: "Choose the goal file, or paste the goal as text." };
  let read = "";
  if (hasFile) {
    if (file.size > MAX_BYTES) return { error: "That file is larger than 4 MB. Save it again as a smaller PDF, or paste the goal as text." };
    const bytes = Buffer.from(await file.arrayBuffer()), type = typeOf(bytes);
    if (!type) return { error: "Upload a PDF, or a JPG or PNG photo." };
    if (type === "application/pdf") read = (await linesFromPdf(bytes, { boxes: true })).join("\n").trim();
    // A scan can carry a stray word or two, such as the scanner app's name. That is not the goal.
    if (read.replace(/\s/g, "").length < 80) read = "";
  }
  const goalText = [read, typed].filter(Boolean).join("\n\n");
  if (goalText.length > MAX_GOAL) return { error: "That goal is too long to read in one go. Upload only the pages with the goal." };
  const id = await addReview(me.teamId, {
    userId: member?.id ?? null, name, greeting: words(f, "greeting", 80) || firstName(name), email,
    rankNow, rankWant: rank(f, "rankWant") ?? null, notes: words(f, "notes", 1500) || null, goalText,
  });
  redirect(`/goal-review/${id}`);
}

export async function addFigures(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const r = await reviewById(me.teamId, words(f, "id", 60));
  if (!r) return { error: "That goal could not be found." };
  const file = f.get("file"), who = words(f, "who", 120), month = words(f, "month", 30);
  if (!(file instanceof File) || !file.size) return { error: "Choose the Excel file you exported from NeoLife." };
  if (file.size > MAX_BYTES) return { error: "That file is larger than 4 MB." };
  if (!who || !month) return { error: "Type their name or NeoLife ID, and choose the month." };
  let table: string[][];
  try { table = sheetRows(Buffer.from(await file.arrayBuffer())); }
  catch { return { error: "That is not an Excel (.xlsx) file we can read. Press Export to Excel on the report and upload that file." }; }
  let figures: Figures;
  try { figures = figuresFor(table, who, month); }
  catch (e) { return { error: (e as Error).message }; }
  await saveFigures(me.teamId, r.id, figures);
  revalidatePath(`/goal-review/${r.id}`);
  return { ok: `Added the ${month} figures for ${figures.name}. They are now in the prompt.` };
}

export async function pasteAnswer(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const r = await reviewById(me.teamId, words(f, "id", 60));
  if (!r) return { error: "That goal could not be found." };
  const read = readAnswer(words(f, "answer", 40_000), r.greeting, me);
  if (!read) return { error: "We could not find the letter in that text. Copy the AI's whole answer, from “=== NOTES FOR THE LEADER ===” to the end, and paste it again." };
  await saveAnswer(me.teamId, r.id, read.analysis, read.letter);
  revalidatePath(`/goal-review/${r.id}`);
  return { ok: "Your letter is ready in step 4." };
}

/** Saves the letter, and also emails it when the leader pressed Send. */
export async function letterAction(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const r = await reviewById(me.teamId, words(f, "id", 60));
  if (!r) return { error: "That goal could not be found." };
  const letter = words(f, "letter", 12_000);
  if (!letter) return { error: "The letter is empty." };
  await saveLetter(me.teamId, r.id, letter);
  revalidatePath(`/goal-review/${r.id}`);
  if (f.get("do") !== "send") return { ok: "Saved. Nothing was sent." };
  if (!r.email) return { error: "There is no email address for this person. Copy the letter and send it yourself." };
  if (/\[\s*(NAME|EMAIL|PHONE|ID)\s*\]/i.test(letter)) return { error: "The letter still has a placeholder such as [NAME]. Replace it, then send." };
  const result = await sendMail({ to: r.email, name: r.name, teamId: me.teamId, subject: `Your ${PLAN_YEAR} goal: advice from ${me.name}`, html: letterHtml(letter) });
  if (notDelivered(result.status)) return { error: `Saved, but not sent. ${mailProblem(result.status, result.error)}` };
  await markLetterSent(me.teamId, r.id);
  await logAudit(me.teamId, me.id, "goal_letter.sent", { review: r.id, user: r.userId });
  return { ok: `Sent to ${r.email}.` };
}

export async function deleteGoal(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  await removeReview(me.teamId, words(f, "id", 60));
  redirect("/goal-review");
}
