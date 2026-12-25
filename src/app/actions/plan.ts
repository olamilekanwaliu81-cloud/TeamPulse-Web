"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { levelOf, num, type Goals, hasGoals } from "@/lib/plan/goals";
import { goalsFromPdf } from "@/lib/plan/read";
import { planOf, savePlan } from "@/lib/plan/store";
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
  const data: Goals = { ...(await planOf(u.id))?.data, ...read };
  await savePlan(u, data, { name: file.name.slice(-120), type, bytes });
  if (hasGoals(data)) after(() => sendSaved(u, data));
  revalidatePath("/plan");
  return { ok: hasGoals(read) ? "Saved. Your goals were read from the file: see your advice below." : "Your file is saved. We could not read the boxes in it, so please type your main goals in the form below." };
}

export async function saveGoals(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireUser();
  const text = (k: string, max = 600) => String(f.get(k) ?? "").trim().slice(0, max) || undefined;
  const typed: Goals = {
    levelNow: levelOf(text("levelNow")), levelWant: levelOf(text("levelWant")),
    why: text("why"), firstAction: text("firstAction"),
    avgEarnings: num(text("avgEarnings")), goalEarnings: num(text("goalEarnings")),
    avgQpv: num(text("avgQpv")), goalQpv: num(text("goalQpv")),
    recruitsPerMonth: num(text("recruitsPerMonth")),
    dailyProspects: num(text("dailyProspects")), dailyFollowups: num(text("dailyFollowups")),
    develop: (text("develop") ?? "").split(/[\n,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 12),
  };
  if (!typed.levelWant && typed.levelWant !== 0) return { error: "Choose the level you want by December 2027." };
  if (typed.goalQpv === undefined) return { error: "Enter the monthly QPV you aim for in December." };
  const data: Goals = { ...(await planOf(u.id))?.data, ...typed };
  await savePlan(u, data);
  after(() => sendSaved(u, data));
  revalidatePath("/plan");
  return { ok: "Your 2027 goals are saved." };
}
