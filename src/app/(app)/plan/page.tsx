import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { scopeFor, teamMembers } from "@/lib/users";
import { RANKS, firstName, rankName } from "@/lib/rules";
import { dmy } from "@/lib/format";
import { dmyDay } from "@/lib/checkins";
import { analyze, hasGoals, monthPlan, targetsDone, type Goals } from "@/lib/plan/goals";
import { planOf, teamPlans, type Plan } from "@/lib/plan/store";
import { dueDay } from "@/lib/plan/mail";
import { saveGoals, uploadPlan } from "@/app/actions/plan";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "2027 Plan" };

const card = { marginTop: 16, maxWidth: 760 };

function status(p: Plan | undefined) {
  if (p?.submittedAt) return <span className="pill good">Uploaded {dmy(p.submittedAt)}</span>;
  if (p?.downloadedAt) return <span className="pill warn">Downloaded, not uploaded</span>;
  return <span className="pill bad">Not started</span>;
}

function Advice({ goals, name, rank }: { goals: Goals; name: string; rank: number }) {
  const a = analyze(goals, name, rank);
  return (
    <section className="card" style={card}>
      <h3>Goal review</h3>
      <p className="sub">Your uploaded plan and your section 3 targets, reviewed together.</p>
      {a.strengths.length > 0 && <><p><b>What is good</b></p><ul>{a.strengths.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {a.work.length > 0 && <><p style={{ marginTop: 10 }}><b>Areas to work on</b></p><ul>{a.work.map((x) => <li key={x}>{x}</li>)}</ul></>}
      <p className="rule" style={{ marginTop: 12 }}>{a.encouragement}</p>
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

function Months({ goals, rank }: { goals: Goals; rank: number }) {
  return (
    <section className="card" style={card}>
      <h3>Month by month</h3>
      <p className="sub">Numbers you wrote are used. Where a box was empty, a suggestion for your level fills it. Each month&apos;s plan is emailed at the start of that month.</p>
      {Array.from({ length: 12 }, (_, i) => monthPlan(goals, rank, i + 1)).map((p) => (
        <details key={p.month} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
          <summary><b>{p.name}</b> <span className="sub">{p.personal} recruit{p.personal === 1 ? "" : "s"}{p.team ? ` · ${p.team} team` : ""}{p.qpv ? ` · ${p.qpv.toLocaleString("en-US")} QPV` : ""}</span></summary>
          <p className="sub" style={{ margin: "8px 0" }}>{p.focus}.</p>
          <ul>{p.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      ))}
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
    const plan = await planOf(m.id);
    return (
      <>
        <div className="head"><div><h2>{m.name}: 2027 plan</h2><p className="sub" style={{ margin: "2px 0 0" }}>{rankName(m.rank)}</p></div><Link className="btn" href="/plan">Back</Link></div>
        <section className="card" style={card}>
          <p>{status(plan ?? undefined)}</p>
          {plan?.fileName && <p style={{ marginTop: 10 }}><a className="btn primary" href={`/plan-files/uploaded?user=${m.id}`} download>Download {firstName(m.name)}&apos;s filled plan</a></p>}
        </section>
        {plan && hasGoals(plan.data) && <Targets g={plan.data} />}
        {plan?.submittedAt && targetsDone(plan.data) ? <><Advice goals={plan.data} name={m.name} rank={m.rank} /><Months goals={plan.data} rank={m.rank} /></>
          : <section className="card" style={card}><p className="sub">The review appears when the plan is uploaded and the section 3 targets are saved.</p></section>}
      </>
    );
  }

  const [plan, plans] = await Promise.all([planOf(viewer.id), mine.length ? teamPlans(viewer.teamId) : Promise.resolve(new Map<string, Plan>())]);
  const g: Goals = plan?.data ?? {};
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
        <p className="sub">PDF, or a clear photo (JPG or PNG), up to 4 MB. You, your team leader and your upline can see it, including the money plan.</p>
        <p className="sub">Only a PDF filled in on a phone or computer can be read for your review. You can upload a new copy at any time: it replaces the old one, and your saved targets and monthly emails carry on.</p>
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

      {plan?.submittedAt && targetsDone(g) && <><Advice goals={g} name={viewer.name} rank={viewer.rank} /><Months goals={g} rank={viewer.rank} /></>}
      {plan?.submittedAt && !targetsDone(g) && <p className="notice">Check section 3 and press <b>Save my targets</b>. Your goal review and month by month plan then appear here.</p>}

      {mine.length > 0 && (
        <section className="card" style={card}>
          <h3>{viewer.role === "admin" ? "Team plans" : "My downline's plans"}</h3>
          <p className="sub">{mine.filter((x) => plans.get(x.id)?.submittedAt).length} of {mine.length} uploaded.</p>
          <div className="rows">{[...mine].sort((a, b) => a.name.localeCompare(b.name)).map((x) => (
            <div className="row" key={x.id}><div className="grow"><div className="name">{x.name}</div><div className="sub mono">{x.tpId}</div></div>{status(plans.get(x.id))}<Link className="btn sm" href={`/plan?user=${x.id}`}>Open</Link></div>
          ))}</div>
        </section>
      )}
    </>
  );
}
