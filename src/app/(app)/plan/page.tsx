import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { scopeFor, teamMembers } from "@/lib/users";
import { RANKS, firstName, rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import type { User } from "@/lib/users";
import { draftMonth, ensureRead, monthsOf, waiting, type MonthBody, type MonthRow, type ReviewBody } from "@/lib/plan/months";
import { dmy } from "@/lib/format";
import { dmyDay } from "@/lib/checkins";
import { MONTH_NAMES, SELF_APPROVE_RANK, canApprove, goalMonth, hasGoals, targetsDone, type Goals, type Report } from "@/lib/plan/goals";
import { planOf, teamPlans, type Plan } from "@/lib/plan/store";
import { dueDay } from "@/lib/plan/mail";
import { saveGoals, sendReport, uploadPlan } from "@/app/actions/plan";
import { ActionForm } from "@/components/ActionForm";
import { ReviewSections } from "@/components/ReviewSections";

export const metadata = { title: "2027 Plan" };

const card = { marginTop: 16, maxWidth: 760 };

function status(p: Plan | undefined) {
  if (p?.submittedAt) return <span className="pill good">Uploaded {dmy(p.submittedAt)}</span>;
  if (p?.downloadedAt) return <span className="pill warn">Downloaded, not uploaded</span>;
  return <span className="pill bad">Not started</span>;
}

function Review({ r }: { r: ReviewBody }) {
  return (
    <section className="card" style={card}>
      <h3>Goal review</h3>
      <p className="sub">From your uploaded plan and your section 3 targets.</p>
      {r.letter && <p style={{ whiteSpace: "pre-line", lineHeight: 1.6, marginTop: 12 }}>{r.letter}</p>}
      {r.note && <p className="notice">{r.note}</p>}
      <ReviewSections strengths={r.strengths} work={r.work} />
      <p className="rule" style={{ marginTop: 12 }}>{r.encouragement}</p>
    </section>
  );
}

function Targets({ g }: { g: Goals }) {
  const naira = (v?: number) => (v === undefined ? "—" : `₦${v.toLocaleString("en-US")}`);
  const dollar = (v?: number) => (v === undefined ? "—" : `$${v.toLocaleString("en-US")}`);
  return (
    <section className="card" style={card}>
      <h3>2027 targets</h3>
      <div className="kv">
        <div><div className="k">Status now</div><div className="v">{g.levelNow === undefined ? "—" : rankName(g.levelNow)}</div></div>
        <div><div className="k">Status wanted</div><div className="v">{g.levelWant === undefined ? "—" : rankName(g.levelWant)}</div></div>
        <div><div className="k">People in team</div><div className="v">{g.goalTeam?.toLocaleString("en-US") ?? "—"}</div></div>
        <div><div className="k">Real-life total</div><div className="v">{naira(g.yearReal)}</div></div>
        <div><div className="k">Online total</div><div className="v">{dollar(g.yearOnline)}</div></div>
      </div>
    </section>
  );
}

/** `previews` shows months not yet sent. Only someone who can approve them may see those. */
function Months({ u, goals, rows, open, previews }: { u: User; goals: Goals; rows: Map<number, MonthRow>; open: number; previews: boolean }) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => previews || rows.get(m)?.sentAt);
  if (!months.length) return null;
  return (
    <section className="card" style={card}>
      <h3>Month by month</h3>
      <p className="sub">January&apos;s goal comes on 30 December and each later month on the 15th of the month before.{previews ? " Months marked “preview” are not sent yet and can still change." : " Your monthly report shapes the next one."}</p>
      {months.map((m) => {
        const row = rows.get(m);
        const sent = row?.sentAt && row.body ? (row.body as MonthBody) : undefined;
        const p = sent ?? draftMonth(u, goals, rows, m);
        return (
          <details key={m} open={m === open} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
            <summary><b>{p.name}</b> <span className="sub">{p.personal} recruit{p.personal === 1 ? "" : "s"}{p.team ? ` · ${p.team} team` : ""}{p.qpv ? ` · ${p.qpv.toLocaleString("en-US")} QPV` : ""}</span> {!sent && <span className="pill">preview</span>}{row?.report && <span className="pill good">reported</span>}</summary>
            <p className="sub" style={{ margin: "8px 0" }}>{p.focus}.</p>
            {sent?.note && <p className="notice">{sent.note}</p>}
            {p.motivation && <p className="rule">{p.motivation}</p>}
            {p.changes.length > 0 && <><p><b>Adjusted after your report</b></p><ul>{p.changes.map((t) => <li key={t}>{t}</li>)}</ul></>}
            <p><b>What to do</b></p><ul>{p.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
            <p style={{ marginTop: 8 }}><b>Week by week</b></p><ul>{p.weeks.map((t) => <li key={t}>{t}</li>)}</ul>
          </details>
        );
      })}
    </section>
  );
}

function ReportForm({ month, report }: { month: number; report: Report | null | undefined }) {
  const box = (name: "personal" | "team" | "qpv" | "prospects", label: string) => (
    <div className="field"><label htmlFor={`r-${name}`}>{label}</label><input id={`r-${name}`} name={name} type="text" inputMode="numeric" defaultValue={report?.[name] ?? ""} /></div>
  );
  return (
    <section className="card" style={card}>
      <h3>How did {MONTH_NAMES[month - 1]} go?</h3>
      <p className="sub">Say what you achieved and what you did not. Your next monthly goal is adjusted from this. Send it by the 12th; you can change it and send again.</p>
      <ActionForm key={month} action={sendReport} submit={report ? "Update my report" : "Send my report"}>
        <input type="hidden" name="month" value={month} />
        {box("personal", "People I recruited myself")}
        {box("team", "People my team recruited")}
        {box("qpv", "My QPV")}
        {box("prospects", "New people I spoke to")}
        <div className="field"><label htmlFor="r-done">What I achieved</label><textarea id="r-done" name="done" rows={3} maxLength={600} defaultValue={report?.done ?? ""} /></div>
        <div className="field"><label htmlFor="r-missed">What I did not achieve, and what I faced</label><textarea id="r-missed" name="missed" rows={3} maxLength={600} defaultValue={report?.missed ?? ""} /></div>
      </ActionForm>
    </section>
  );
}

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const viewer = await requireUser();
  const wanted = (await searchParams).user;
  const all = await teamMembers(viewer.teamId);
  const mine = scopeFor(viewer, all).filter((x) => x.status !== "inactive");

  if (wanted && wanted !== viewer.id) {
    const m = mine.find((x) => x.id === wanted);
    if (!m) notFound();
    const found = await planOf(m.id);
    const plan = found && (await ensureRead(m, found));
    const rows = await monthsOf(m.id);
    const mayApprove = canApprove(viewer, m.id);
    const review = mayApprove || rows.get(0)?.sentAt ? (rows.get(0)?.body as ReviewBody | null | undefined) : undefined;
    return (
      <>
        <div className="head"><div><h2>{m.name}: 2027 plan</h2><p className="sub" style={{ margin: "2px 0 0" }}>{rankName(m.rank)}</p></div><Link className="btn" href="/plan">Back</Link></div>
        <section className="card" style={card}>
          <p>{status(plan ?? undefined)}</p>
          {plan?.fileName && <p style={{ marginTop: 10 }}><a className="btn primary" href={`/plan-files/uploaded?user=${m.id}`} download>Download {firstName(m.name)}&apos;s filled plan</a></p>}
        </section>
        {plan && hasGoals(plan.data) && <Targets g={plan.data} />}
        {plan?.submittedAt ? <>
          {viewer.role === "admin" && <p style={{ marginTop: 14 }}><Link className="btn primary" href="/plan/approve">Review and approve</Link></p>}
          {review && <Review r={review} />}
          <Months u={m} goals={plan.data} rows={rows} open={goalMonth(realToday())} previews={mayApprove} />
          {[...rows.values()].filter((r) => r.report).sort((a, b) => b.month - a.month).map((r) => (
            <section className="card" style={card} key={r.month}><h3>{MONTH_NAMES[r.month - 1]} report</h3>
              <p>Recruited {r.report!.personal} · team {r.report!.team ?? "—"} · {r.report!.qpv} QPV · spoke to {r.report!.prospects ?? "—"}</p>
              {r.report!.done && <p><b>Achieved:</b> {r.report!.done}</p>}{r.report!.missed && <p><b>Not achieved:</b> {r.report!.missed}</p>}
            </section>
          ))}
        </> : <section className="card" style={card}><p className="sub">The review appears when the plan is uploaded.</p></section>}
      </>
    );
  }

  const [found, plans, rows] = await Promise.all([planOf(viewer.id), mine.length ? teamPlans(viewer.teamId) : Promise.resolve(new Map<string, Plan>()), monthsOf(viewer.id)]);
  const plan = found && (await ensureRead(viewer, found));
  const g: Goals = plan?.data ?? {};
  const current = goalMonth(realToday());
  const review = rows.get(0)?.sentAt ? (rows.get(0)!.body as ReviewBody) : undefined;
  // The report is for the month under way; if it has no goal yet, for the one just ended.
  const reportFor = current && rows.get(current)?.sentAt ? current : current > 1 && rows.get(current - 1)?.sentAt ? current - 1 : 0;
  const selfApproves = viewer.rank >= SELF_APPROVE_RANK;
  const approves = viewer.role === "admin" || selfApproves;
  const needsMine = approves && !!plan?.submittedAt && (waiting(rows.get(0), plan.submittedAt) || (current > 0 && waiting(rows.get(current), plan.submittedAt)));
  const level = (name: string, label: string, value: number | undefined) => (
    <div className="field"><label htmlFor={`g-${name}`}>{label}</label>
      <select id={`g-${name}`} key={value ?? ""} name={name} defaultValue={value === undefined ? "" : rankName(value)}>
        <option value="">Choose</option>{RANKS.map((r) => <option key={r.name}>{r.name}</option>)}
      </select></div>
  );
  const box = (name: string, label: string, value: string | number | undefined) => (
    <div className="field"><label htmlFor={`g-${name}`}>{label}</label><input id={`g-${name}`} name={name} type="text" inputMode="numeric" defaultValue={value ?? ""} /></div>
  );
  return (
    <>
      <div className="head"><div><h2>My 2027 Plan</h2><p className="sub" style={{ margin: "2px 0 0" }}>Download, fill in, upload. Your goals are kept here all year.</p></div>{status(plan ?? undefined)}</div>
      {needsMine && (
        <section className="card" style={card}>
          <h3>Your own goal is waiting for your approval</h3>
          <p className="sub">As {rankName(viewer.rank)} you can read it, change it and approve it yourself.</p>
          <p><Link className="btn primary" href="/plan/approve">Review and approve my goal</Link></p>
        </section>
      )}
      {plan?.downloadedAt && !plan.submittedAt && <p className="notice bad">Fill your plan and upload it by <b>{dmyDay(dueDay(plan.downloadedAt))}</b>.</p>}

      <section className="card" style={card}>
        <h3>1. Download</h3>
        <div className="rows">
          {[["guide", "How to fill your plan", "Read this first"], ["planner", "My 2027 Growth Plan", "Fill it on your phone or computer with Adobe Acrobat Reader"], ["print", "My 2027 Growth Plan (second copy)", "Print it and write with a pen"]].map(([k, t, s]) => (
            <div className="row" key={k}><div className="grow"><div className="name">{t}</div><div className="sub">{s}</div></div><a className="btn primary" href={`/plan-files/${k}`} download>Download PDF</a></div>
          ))}
        </div>
      </section>

      <section className="card" style={card}>
        <h3>2. Upload your filled plan</h3>
        <p className="sub">PDF (or a photo), up to 4 MB. You, your team leader and your upline can see it, including the money plan.</p>
        <p className="sub">A PDF with typed text can be read, including one made with Google Docs or Word. A photo or scan is kept but cannot be read. You can upload a new copy at any time: it replaces the old one, and your saved targets and monthly emails carry on.</p>
        <ActionForm action={uploadPlan} submit={plan?.fileName ? "Upload again" : "Upload my plan"}>
          <div className="field"><label htmlFor="plan-file">Filled plan</label><input id="plan-file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" /></div>
        </ActionForm>
        {plan?.fileName && <p style={{ marginTop: 10 }}><a className="link" href="/plan-files/uploaded" download>Download the copy you uploaded</a> <span className="sub">({plan.fileName})</span></p>}
      </section>

      <section className="card" style={card}>
        <h3>3. My 2027 targets</h3>
        <p className="sub">Five quick answers. What we can read from your PDF is filled in for you.</p>
        <ActionForm key={String(plan?.submittedAt?.getTime() ?? 0)} action={saveGoals} submit="Save my targets" secondary>
          {level("levelNow", "My status now", g.levelNow ?? viewer.rank)}
          {level("levelWant", "Status I want by December 2027", g.levelWant)}
          {box("goalTeam", "Number of people I want in my team by December", g.goalTeam)}
          {box("yearReal", "Total I want to make in 2027 from my real-life business (₦)", g.yearReal)}
          {box("yearOnline", "Total I want to make in 2027 online ($)", g.yearOnline)}
        </ActionForm>
      </section>

      {reportFor > 0 && <ReportForm month={reportFor} report={rows.get(reportFor)?.report} />}
      {plan?.submittedAt && review && <Review r={review} />}
      {plan?.submittedAt && <Months u={viewer} goals={g} rows={rows} open={current} previews={approves && !!review} />}
      {plan?.submittedAt && !review && !approves && <p className="notice">Your plan is in. The breakdown of your goal will appear here and come to your email when it is ready.</p>}

      {mine.length > 0 && (
        <section className="card" style={card}>
          <h3>{viewer.role === "admin" ? "Team plans" : "My downline's plans"}</h3>
          {viewer.role === "admin" && <p style={{ margin: "6px 0" }}><Link className="btn primary" href="/plan/approve">Review and approve goals</Link></p>}
          <p className="sub">{mine.filter((x) => plans.get(x.id)?.submittedAt).length} of {mine.length} uploaded.</p>
          <div className="rows">{[...mine].sort((a, b) => a.name.localeCompare(b.name)).map((x) => (
            <div className="row" key={x.id}><div className="grow"><div className="name">{x.name}</div><div className="sub mono">{x.tpId}</div></div>{status(plans.get(x.id))}<Link className="btn sm" href={`/plan?user=${x.id}`}>Open</Link></div>
          ))}</div>
        </section>
      )}
    </>
  );
}
