import { currentUser } from "@/lib/auth";
import { realToday, today } from "@/lib/clock";
import { answersOf, teamMonthAnswers } from "@/lib/answers";
import { monthLabel, parseDay } from "@/lib/checkins";
import { scopeFor, teamMembers, teamName, type User } from "@/lib/users";
import { rankName } from "@/lib/rules";
import { RANGE_LABEL, buildRecord, parseRange, rangeStart } from "@/lib/record";
import { recordsPdf, type PdfPerson } from "@/lib/pdf";
import { dmy } from "@/lib/format";

export const dynamic = "force-dynamic";

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "member";
const pdf = (bytes: Uint8Array, file: string) =>
  new Response(bytes as unknown as BodyInit, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "private, no-store" } });

/**
 * The record as a PDF.
 * /records/pdf?range=6                 your own record
 * /records/pdf?user=<id>&range=12      someone in your team (a team leader: anyone; a member: their downline)
 * /records/pdf?month=2026-11-01        team leader only: everyone's answers for one month
 */
export async function GET(req: Request) {
  const viewer = await currentUser();
  if (!viewer) return new Response("Please sign in first.", { status: 401 });
  const q = new URL(req.url).searchParams, T = await today();
  const [all, team] = await Promise.all([teamMembers(viewer.teamId), teamName(viewer.teamId)]);
  const generated = dmy(new Date());

  const month = q.get("month");
  if (month) {
    if (viewer.role !== "admin" || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month)) return new Response("Not found", { status: 404 });
    const answers = await teamMonthAnswers(viewer.teamId, month);
    const people: PdfPerson[] = all.filter((x) => x.role === "member" && x.status !== "invited").sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ name: p.name, tpId: p.tpId, neoId: p.neoId, title: rankName(p.rank), months: buildRecord(answers.filter((a) => a.userId === p.id), { joined: realToday(p.joinedAt), today: T, from: month, to: month }) }))
      .filter((p) => p.months.length); // someone who joined after this month has nothing to show
    const label = `${monthLabel(parseDay(month).y, parseDay(month).m)} ${parseDay(month).y}`;
    return pdf(await recordsPdf({ team, heading: `Team record, ${label}`, generated, people }), `TeamPulse-team-${month.slice(0, 7)}.pdf`);
  }

  const target: User | undefined = all.find((x) => x.id === (q.get("user") ?? viewer.id));
  if (!target || (target.id !== viewer.id && !scopeFor(viewer, all).some((x) => x.id === target.id))) return new Response("Not found", { status: 404 });
  const range = parseRange(q.get("range")), answers = await answersOf(target.id), joined = realToday(target.joinedAt);
  const months = buildRecord(answers, { joined, today: T, from: rangeStart(range, T, joined, answers) });
  const person: PdfPerson = { name: target.name, tpId: target.tpId, neoId: target.neoId, title: rankName(target.rank), months };
  return pdf(await recordsPdf({ team, heading: `Check-in record, ${RANGE_LABEL[range].toLowerCase()}`, generated, people: [person] }), `TeamPulse-record-${slug(target.name)}-${range}.pdf`);
}
