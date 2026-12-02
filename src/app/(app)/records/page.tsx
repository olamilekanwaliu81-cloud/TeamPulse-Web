import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { realToday, today } from "@/lib/clock";
import { answersOf, teamMonthAnswers } from "@/lib/answers";
import { CI, KEYS, isKey, monthLabel, parseDay, ymd, type Day } from "@/lib/checkins";
import { teamMembers } from "@/lib/users";
import { buildRecord, parseRange, rangeStart } from "@/lib/record";
import { LineList, RangeBar, RecordView, StatePill } from "@/components/RecordView";

export const metadata = { title: "Records" };

const MONTH = /^\d{4}-\d{2}-01$/;

export default async function Records({ searchParams }: { searchParams: Promise<{ range?: string; month?: string; q?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams, T = await today();

  if (u.role !== "admin") {
    // A member sees everything they have sent, and can download it.
    const range = parseRange(sp.range), mine = await answersOf(u.id), joined = realToday(u.joinedAt);
    const months = buildRecord(mine, { joined, today: T, from: rangeStart(range, T, joined, mine) });
    return (
      <>
        <div className="head"><div><h2>My records</h2><p className="sub" style={{ margin: "2px 0 0" }}>Everything you have sent your team leader, month by month: your goals, your PPV and QPV and your monthly responsibility.</p></div>
          <a className="btn primary" href={`/records/pdf?range=${range}`} download>Download PDF</a></div>
        <div className="rec-bar" style={{ margin: "12px 0 16px" }}><RangeBar base="/records" current={range} /></div>
        <RecordView months={months} />
      </>
    );
  }

  // The team leader sees what everyone sent in one month, question by question.
  const { y, m } = parseDay(T), current = ymd(y, m, 1);
  const choices = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(y, m - i, 1, 12)); return ymd(d.getUTCFullYear(), d.getUTCMonth(), 1); });
  const month: Day = MONTH.test(sp.month ?? "") && choices.includes(sp.month!) ? sp.month! : current;
  const only = isKey(sp.q) ? sp.q : null;
  const [all, answers] = await Promise.all([teamMembers(u.teamId), teamMonthAnswers(u.teamId, month)]);
  const people = all.filter((x) => x.role === "member" && x.status !== "invited").sort((a, b) => a.name.localeCompare(b.name));
  const rec = new Map(people.map((p) => [p.id, buildRecord(answers.filter((a) => a.userId === p.id), { joined: realToday(p.joinedAt), today: T, from: month, to: month })[0]]));
  const label = `${monthLabel(parseDay(month).y, parseDay(month).m)} ${parseDay(month).y}`;
  const href = (o: { month?: string; q?: string | null }) => `/records?month=${o.month ?? month}${(o.q === undefined ? only : o.q) ? `&q=${o.q === undefined ? only : o.q}` : ""}`;

  return (
    <>
      <div className="head"><div><h2>Records</h2><p className="sub" style={{ margin: "2px 0 0" }}>What your team sent in {label}, question by question. Open a member from the Team page to see all their months.</p></div>
        <a className="btn primary" href={`/records/pdf?month=${month}`} download>Download {label} as PDF</a></div>
      <div className="rec-bar" style={{ margin: "12px 0 8px" }}>
        <div className="inline" role="group" aria-label="Month">
          {choices.slice(0, 6).map((c) => <Link key={c} className={`btn sm ${c === month ? "primary" : ""}`} href={href({ month: c })} prefetch={false}>{monthLabel(parseDay(c).y, parseDay(c).m).slice(0, 3)} {parseDay(c).y}</Link>)}
          <form action="/records" method="get" className="inline">
            {only && <input type="hidden" name="q" value={only} />}
            <select name="month" defaultValue={month} aria-label="Older months">{choices.map((c) => <option key={c} value={c}>{monthLabel(parseDay(c).y, parseDay(c).m)} {parseDay(c).y}</option>)}</select>
            <button className="btn sm" type="submit">Show</button>
          </form>
        </div>
      </div>
      <div className="rec-bar" style={{ marginBottom: 16 }}>
        <div className="inline" role="group" aria-label="Question">
          <Link className={`btn sm ${only === null ? "primary" : ""}`} href={href({ q: null })} prefetch={false}>All questions</Link>
          {KEYS.map((k) => <Link key={k} className={`btn sm ${only === k ? "primary" : ""}`} href={href({ q: k })} prefetch={false}>{CI[k].title}</Link>)}
        </div>
      </div>
      <div className="rec">
        {people.length === 0 && <section className="card"><p className="sub">Nobody has joined yet.</p></section>}
        {KEYS.filter((k) => !only || k === only).map((k) => {
          const rows = people.flatMap((p) => { const it = rec.get(p.id)?.items.find((i) => i.key === k); return it ? [{ p, it }] : []; })
            .sort((a, b) => (a.it.state === "answered" ? 0 : 1) - (b.it.state === "answered" ? 0 : 1) || a.p.name.localeCompare(b.p.name));
          if (!rows.length) return null;
          const n = rows.filter((r) => r.it.state === "answered").length;
          return (
            <section className="card" key={k}>
              <h3>{CI[k].title} <span className="sub">· the {CI[k].day} · {n} of {rows.length} answered</span></h3>
              {rows.map(({ p, it }) => (
                <div className="rec-item" key={p.id}>
                  <div className="rec-head"><Link href={`/team/${p.id}#record`}><b>{p.name}</b></Link><span className="sub mono">{p.tpId}</span><StatePill item={it} /></div>
                  <LineList lines={it.lines} />
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
