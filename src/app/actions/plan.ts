"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { afterUpload, levelOf, num, targetsDone, type Goals, hasGoals } from "@/lib/plan/goals";
import { goalsFromPdf } from "@/lib/plan/read";
import { planOf, savePlan, saveTargets } from "@/lib/plan/store";
import { sendSaved } from "@/lib/plan/mail";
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
  if (targetsDone(data)) after(() => sendSaved(u, data));
  revalidatePath("/plan");
  const next = targetsDone(data) ? "See your review below." : "Now check section 3 and save your targets to see your review.";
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
  if (plan?.submittedAt) after(() => sendSaved(u, data));
  revalidatePath("/plan");
  return { ok: plan?.submittedAt ? "Your targets are saved." : "Your targets are saved. Remember to upload your filled plan too." };
}
