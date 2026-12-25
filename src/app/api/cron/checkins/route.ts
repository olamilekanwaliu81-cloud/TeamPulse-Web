import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { realToday } from "@/lib/clock";
import { runDailyJob } from "@/lib/reminders";
import { runPlanJob } from "@/lib/plan/mail";

export const dynamic = "force-dynamic";

// Vercel calls this every morning (see vercel.json) and sends "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret ?? ""}`;
  const ok = !!secret && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const day = realToday();
  const checkins = await runDailyJob(day);
  // A problem with the plan emails must not hide that the check-in emails went out.
  const plans = await runPlanJob(day).catch((e) => { console.error("Plan emails failed:", e); return { error: "plan emails failed" }; });
  return NextResponse.json({ ok: true, ...checkins, plans });
}
