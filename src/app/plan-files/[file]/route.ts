import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { after } from "next/server";
import { currentUser } from "@/lib/auth";
import { markDownloaded, planOf } from "@/lib/plan/store";
import { sendStarted } from "@/lib/plan/mail";

export const dynamic = "force-dynamic";

const FILES: Record<string, [disk: string, name: string]> = {
  guide: ["guide.pdf", "How_to_Fill_Your_2027_Plan.pdf"],
  planner: ["planner.pdf", "My_2027_Growth_Plan.pdf"],
  print: ["planner-print.pdf", "My_2027_Growth_Plan_print.pdf"],
};

/** The blank plan files. Downloading a planner starts the two days for uploading it. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Please sign in first.", { status: 401 });
  const key = (await params).file;
  const entry = Object.hasOwn(FILES, key) ? FILES[key] : undefined;
  if (!entry) return new Response("Not found", { status: 404 });
  const bytes = await readFile(join(process.cwd(), "assets", "plan-2027", entry[0]));
  if (key !== "guide") {
    await markDownloaded(u);
    after(async () => {
      const plan = await planOf(u.id);
      if (plan?.downloadedAt && !plan.submittedAt) await sendStarted(u, plan.downloadedAt);
    });
  }
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${entry[1]}"`, "Cache-Control": "private, no-store" } });
}
