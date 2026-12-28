import Link from "next/link";
import { monthsOf, type MonthBody, type ReviewBody } from "@/lib/plan/months";
import { PLAN_YEAR } from "@/lib/plan/goals";

/** The breakdown a person has been sent, on their home page. Shows nothing until something is sent. */
export async function MyGoal({ userId }: { userId: string }) {
  const rows = await monthsOf(userId);
  const sent = [...rows.values()].filter((r) => r.sentAt && r.body).sort((a, b) => b.month - a.month);
  const review = sent.find((r) => r.month === 0)?.body as ReviewBody | undefined;
  const p = sent.find((r) => r.month > 0)?.body as MonthBody | undefined;
  if (!review && !p) return null;
  return (
    <section className="card" style={{ maxWidth: 720 }}>
      <h3>{p ? `My goal for ${p.name} ${PLAN_YEAR}` : `My ${PLAN_YEAR} goal`}</h3>
      {p ? (
        <>
          <p><b>{p.personal} recruit{p.personal === 1 ? "" : "s"}{p.team ? ` · ${p.team} team` : ""}{p.qpv ? ` · ${p.qpv.toLocaleString("en-US")} QPV` : ""}</b></p>
          {p.motivation && <p className="rule" style={{ marginTop: 10 }}>{p.motivation}</p>}
          <p style={{ marginTop: 10 }}><b>What to do</b></p><ul>{p.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
          <details style={{ marginTop: 8 }}><summary className="link">Week by week</summary><ul>{p.weeks.map((t) => <li key={t}>{t}</li>)}</ul></details>
        </>
      ) : <p className="rule">{review!.encouragement}</p>}
      <p style={{ marginTop: 12 }}><Link className="btn primary" href="/plan">{review ? "Read my review and full plan" : "Open my 2027 plan"}</Link></p>
    </section>
  );
}
