import Link from "next/link";
import { CI, dmyDay } from "@/lib/checkins";
import { PAID_TEXT, RANGES, RANGE_LABEL, paidSummary, type Item, type Line, type MonthRecord, type Paid, type Range } from "@/lib/record";

const PAID_CLASS: Record<Paid, string> = { paid: "good", unpaid: "bad", none: "warn", open: "", na: "" };

/** What was answered, label by label, with every goal on its own line. */
export function LineList({ lines }: { lines: Line[] }) {
  if (!lines.length) return null;
  return (
    <dl className="rec-lines">
      {lines.map((l) => (
        <div key={l.label}>
          <dt>{l.label}</dt>
          <dd>{Array.isArray(l.value) ? <ul>{l.value.map((v, i) => <li key={i}>{v}</li>)}</ul> : l.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The pill that says whether an answer was sent. */
export function StatePill({ item }: { item: Item }) {
  return item.state === "answered" ? <span className="pill good">Answered {dmyDay(item.answeredOn!)}</span>
    : item.state === "missed" ? <span className="pill bad">No answer</span> : <span className="pill warn">Open, no answer yet</span>;
}

/** One question with its answer, as the member sent it. */
export function ItemView({ item }: { item: Item }) {
  return (
    <div className="rec-item">
      <div className="rec-head"><b>{item.title}</b><span className="sub">The {CI[item.key].day}</span><StatePill item={item} /></div>
      <LineList lines={item.lines} />
    </div>
  );
}

/** Choose how far back to look. `base` is the page, `extra` any other parameters it needs to keep. */
export function RangeBar({ base, current, extra = "" }: { base: string; current: Range; extra?: string }) {
  return (
    <div className="inline" role="group" aria-label="How far back to look">
      {RANGES.map((r) => <Link key={r} className={`btn sm ${r === current ? "primary" : ""}`} href={`${base}?range=${r}${extra}`} aria-current={r === current ? "true" : undefined} prefetch={false}>{RANGE_LABEL[r]}</Link>)}
    </div>
  );
}

/** The monthly-responsibility record, then every month with all its answers. */
export function RecordView({ months }: { months: MonthRecord[] }) {
  const s = paidSummary(months), shown = months.filter((m) => m.paid !== "na");
  return (
    <div className="rec">
      {shown.length > 0 && (
        <section className="card">
          <h3>Monthly responsibility</h3>
          <p className="sub" style={{ marginBottom: 10 }}>
            {s.due ? `Paid ${s.paid} of ${s.due} month${s.due === 1 ? "" : "s"}${s.unpaid ? ` · not paid ${s.unpaid}` : ""}${s.none ? ` · no answer ${s.none}` : ""}` : "Nothing was due yet."}
          </p>
          <div className="paidrow">
            {[...shown].reverse().map((m) => (
              <div className="paidchip" key={m.month}><span className="sub">{m.label.slice(0, 3)} {m.label.slice(-4)}</span><span className={`pill ${PAID_CLASS[m.paid]}`}>{PAID_TEXT[m.paid]}</span></div>
            ))}
          </div>
        </section>
      )}
      {months.map((m) => (
        <section className="card" key={m.month}>
          <h3>{m.label}</h3>
          {m.items.length ? m.items.map((it) => <ItemView key={it.key} item={it} />) : <p className="sub">Nothing was due this month.</p>}
        </section>
      ))}
      {months.length === 0 && <section className="card"><p className="sub">No months to show yet.</p></section>}
    </div>
  );
}
