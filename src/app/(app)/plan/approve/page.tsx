import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { realToday } from "@/lib/clock";
import { MONTH_NAMES, PLAN_YEAR, goalMonth } from "@/lib/plan/goals";
import { teamPlans } from "@/lib/plan/store";
import { draftMonth, draftReview, ensureRead, teamMonthRows, waiting } from "@/lib/plan/months";
import { approvePlan } from "@/app/actions/plan";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Approve goals" };

const card = { marginTop: 16, maxWidth: 760 };

/** The month whose goal can be prepared today: from the 12th, the one that goes out on the 15th. */
function monthToPrepare(today: string) {
  const [y, m, d] = today.split("-").map(Number);
  const soon = new Date(Date.UTC(y, m - 1, d + 3)).toISOString().slice(0, 10);
  return goalMonth(soon);
}

export default async function ApprovePage() {
  const viewer = await requireUser();
  if (viewer.role !== "admin") notFound();
  const [members, plans, rows] = await Promise.all([teamMembers(viewer.teamId), teamPlans(viewer.teamId), teamMonthRows(viewer.teamId)]);
  const month = monthToPrepare(realToday());
  const items = [];
  for (const u of [...members].sort((a, b) => a.name.localeCompare(b.name))) {
    let plan = plans.get(u.id);
    if (u.status === "inactive" || !plan?.submittedAt) continue;
    const mine = rows.get(u.id);
    const review = waiting(mine?.get(0), plan.submittedAt);
    const monthly = month > 0 && waiting(mine?.get(month), plan.submittedAt);
    if (!review && !monthly) continue;
    plan = await ensureRead(u, plan);
    items.push({ u, plan, mine, review, monthly });
  }
  const area = (name: string, label: string, lines: string[], id: string) => (
    <div className="field"><label htmlFor={id}>{label}</label><textarea id={id} name={name} rows={Math.min(14, lines.length * 2 + 1)} defaultValue={lines.join("\n")} /></div>
  );
  return (
    <>
      <div className="head"><div><h2>Approve goals</h2><p className="sub" style={{ margin: "2px 0 0" }}>Nothing reaches a member until you approve it. One line in a box is one point; edit or delete as you like.</p></div><Link className="btn" href="/plan">Back</Link></div>
      {!items.length && <p className="notice">Nothing is waiting for you.</p>}
      {items.map(({ u, plan, mine, review, monthly }) => {
        const r = review ? draftReview(u, plan.data) : undefined;
        const p = monthly ? draftMonth(u, plan.data, mine, month) : undefined;
        const last = monthly ? mine?.get(month - 1)?.report : undefined;
        return (
          <section className="card" style={card} key={u.id}>
            <h3>{u.name}</h3>
            <p className="sub"><a className="link" href={`/plan-files/uploaded?user=${u.id}`} download>Open the uploaded file</a>{plan.data.fileRead === false && " · The file could not be read, so check it yourself."}</p>
            {r && (
              <details style={{ marginTop: 10 }}><summary><b>Goal review</b></summary>
                <ActionForm action={approvePlan} submit="Approve and send review">
                  <input type="hidden" name="user" value={u.id} /><input type="hidden" name="month" value={0} />
                  {area("strengths", "What is good", r.strengths, `s-${u.id}`)}
                  {area("work", "Areas to work on", r.work, `w-${u.id}`)}
                  <div className="field"><label htmlFor={`e-${u.id}`}>Closing line</label><input id={`e-${u.id}`} name="encouragement" type="text" defaultValue={r.encouragement} /></div>
                  <div className="field"><label htmlFor={`n0-${u.id}`}>Your own note (optional)</label><textarea id={`n0-${u.id}`} name="note" rows={2} /></div>
                </ActionForm>
              </details>
            )}
            {p && (
              <details style={{ marginTop: 10 }}><summary><b>{MONTH_NAMES[month - 1]} {PLAN_YEAR} goal</b></summary>
                {last && <p className="notice">Reported for {MONTH_NAMES[month - 2]}: {last.personal} recruits, {last.qpv} QPV.{last.done ? ` Achieved: ${last.done}.` : ""}{last.missed ? ` Not achieved: ${last.missed}` : ""}</p>}
                <ActionForm action={approvePlan} submit={`Approve ${MONTH_NAMES[month - 1]} goal`}>
                  <input type="hidden" name="user" value={u.id} /><input type="hidden" name="month" value={month} />
                  <div className="field"><label htmlFor={`p-${u.id}`}>Personal recruits</label><input id={`p-${u.id}`} name="personal" type="text" inputMode="numeric" defaultValue={p.personal} /></div>
                  <div className="field"><label htmlFor={`t-${u.id}`}>Team recruits</label><input id={`t-${u.id}`} name="team" type="text" inputMode="numeric" defaultValue={p.team ?? ""} /></div>
                  <div className="field"><label htmlFor={`q-${u.id}`}>QPV</label><input id={`q-${u.id}`} name="qpv" type="text" inputMode="numeric" defaultValue={p.qpv ?? ""} /></div>
                  {area("tasks", "What to do", p.tasks, `k-${u.id}`)}
                  {area("weeks", "Week by week", p.weeks, `wk-${u.id}`)}
                  <div className="field"><label htmlFor={`n-${u.id}`}>Your own note (optional)</label><textarea id={`n-${u.id}`} name="note" rows={2} /></div>
                </ActionForm>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
