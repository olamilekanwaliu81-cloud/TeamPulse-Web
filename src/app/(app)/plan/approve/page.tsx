import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { realToday } from "@/lib/clock";
import { MONTH_NAMES, PLAN_YEAR, SELF_APPROVE_RANK, canApprove, goalMonth, leaderLetter } from "@/lib/plan/goals";
import { teamPlans } from "@/lib/plan/store";
import { draftMonth, draftReview, ensureRead, teamMonthRows, waiting } from "@/lib/plan/months";
import { approvePlan } from "@/app/actions/plan";
import { ActionForm } from "@/components/ActionForm";
import { ReviewSections } from "@/components/ReviewSections";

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
  if (viewer.role !== "admin" && viewer.rank < SELF_APPROVE_RANK) notFound();
  const [members, plans, rows] = await Promise.all([teamMembers(viewer.teamId), teamPlans(viewer.teamId), teamMonthRows(viewer.teamId)]);
  const month = monthToPrepare(realToday());
  const items = [];
  // Your own goal comes first.
  for (const u of members.filter((x) => canApprove(viewer, x.id)).sort((a, b) => Number(b.id === viewer.id) - Number(a.id === viewer.id) || a.name.localeCompare(b.name))) {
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
      <div className="head"><div><h2>Approve goals</h2><p className="sub" style={{ margin: "2px 0 0" }}>Nothing is sent until you approve it. Read it first; open “Edit the wording” only if you want to change something.</p></div><Link className="btn" href="/plan">Back</Link></div>
      {!items.length && <p className="notice">Nothing is waiting for you.</p>}
      {items.map(({ u, plan, mine, review, monthly }) => {
        const r = review ? draftReview(u, plan.data) : undefined;
        const p = monthly ? draftMonth(u, plan.data, mine, month) : undefined;
        const last = monthly ? mine?.get(month - 1)?.report : undefined;
        return (
          <section className="card" style={card} key={u.id}>
            <h3>{u.id === viewer.id ? `${u.name} (your own goal)` : u.name}</h3>
            <p className="sub"><a className="link" href={`/plan-files/uploaded?user=${u.id}`} download>Open the uploaded file</a>{plan.data.fileRead === false && " · The file could not be read, so check it yourself."}</p>
            {r && (
              <details style={{ marginTop: 10 }}><summary><b>Goal review</b></summary>
                <ActionForm action={approvePlan} submit="Approve and send review">
                  <input type="hidden" name="user" value={u.id} /><input type="hidden" name="month" value={0} />
                  {u.id !== viewer.id && (
                    <div className="field">
                      <label htmlFor={`l-${u.id}`}>Your letter to {u.name}</label>
                      <textarea id={`l-${u.id}`} name="letter" rows={16} defaultValue={leaderLetter(plan.data, u.name, u.rank, viewer)} />
                      <p className="sub">Sent above the review. Change anything, such as the first line to “Dear Mr …”. Empty it to send the review alone.</p>
                    </div>
                  )}
                  <ReviewSections strengths={r.strengths} work={r.work} />
                  <p className="rule" style={{ margin: "14px 0" }}>{r.encouragement}</p>
                  <details style={{ marginBottom: 12 }}><summary className="link">Edit the wording</summary>
                    <p className="sub">One line is one point. Change or delete as you like.</p>
                    {area("strengths", "What is good", r.strengths, `s-${u.id}`)}
                    {area("work", "Areas to work on", r.work, `w-${u.id}`)}
                    <div className="field"><label htmlFor={`e-${u.id}`}>Closing line</label><input id={`e-${u.id}`} name="encouragement" type="text" defaultValue={r.encouragement} /></div>
                  </details>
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
                  <p><b>What to do</b></p><ul>{p.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
                  <p style={{ marginTop: 8 }}><b>Week by week</b></p><ul>{p.weeks.map((t) => <li key={t}>{t}</li>)}</ul>
                  <details style={{ margin: "10px 0 12px" }}><summary className="link">Edit the wording</summary>
                    {area("tasks", "What to do", p.tasks, `k-${u.id}`)}
                    {area("weeks", "Week by week", p.weeks, `wk-${u.id}`)}
                  </details>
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
