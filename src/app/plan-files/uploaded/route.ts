import { currentUser } from "@/lib/auth";
import { scopeFor, teamMembers } from "@/lib/users";
import { planFile } from "@/lib/plan/store";

export const dynamic = "force-dynamic";

/** A filled plan: your own, or (?user=<id>) someone in your team or downline. */
export async function GET(req: Request) {
  const viewer = await currentUser();
  if (!viewer) return new Response("Please sign in first.", { status: 401 });
  const id = new URL(req.url).searchParams.get("user") ?? viewer.id;
  if (id !== viewer.id && !scopeFor(viewer, await teamMembers(viewer.teamId)).some((x) => x.id === id)) return new Response("Not found", { status: 404 });
  const file = await planFile(id);
  if (!file) return new Response("Not found", { status: 404 });
  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
  return new Response(new Uint8Array(file.bytes), { headers: { "Content-Type": file.type, "Content-Disposition": `attachment; filename="My_2027_plan_filled.${ext}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
