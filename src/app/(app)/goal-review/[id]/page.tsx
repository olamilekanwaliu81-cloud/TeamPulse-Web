import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import { parseDay } from "@/lib/checkins";
import { MONTH_NAMES } from "@/lib/plan/goals";
import { expertPrompt } from "@/lib/plan/prompt";
import { reviewById } from "@/lib/plan/reviews";
import { dmy } from "@/lib/format";
import { addFigures, deleteGoal, pasteAnswer } from "@/app/actions/goal-review";
import { ActionForm } from "@/components/ActionForm";
import { CopyText } from "@/components/CopyText";
import { LetterEditor } from "@/components/LetterEditor";
import { ownGroup, titleWords, isDirector } from "@/lib/plan/report";

export const metadata = { title: "Goal advice" };

const card = { marginTop: 16, maxWidth: 760 };

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const r = await reviewById(me.teamId, (await params).id);
  if (!r) notFound();
  const { y, m, d } = parseDay(realToday());
  const prompt = expertPrompt(r, `${d} ${MONTH_NAMES[m]} ${y}`);
  // The last twelve finished months, newest first.
  const months = Array.from({ length: 12 }, (_, i) => {
    const at = y * 12 + m - 1 - i; // m counts from 0
    return `${MONTH_NAMES[at % 12]} ${Math.floor(at / 12)}`;
  });
  const f = r.figures;
  return (
    <>
      <div className="head"><div><h2>{r.name}</h2><p className="sub" style={{ margin: "2px 0 0" }}>{rankName(r.rankNow)}{r.rankWant !== null && ` · wants ${rankName(r.rankWant)}`} · added {dmy(r.createdAt)}{r.sentAt && ` · letter sent ${dmy(r.sentAt)}`}</p></div><Link className="btn" href="/goal-review">Back</Link></div>

      <section className="card" style={card}>
        <h3>1. Add their NeoLife figures <span className="sub">(optional)</span></h3>
        <p className="sub">In NeoLife, open the Sales Performance Report, choose the month and press Export to Excel. Upload that file here.</p>
        {f && (
          <div style={{ overflowX: "auto", margin: "12px 0" }}>
            <p><b>{f.name}</b>, {f.month}: {titleWords(f.me.title)}, QPV {f.me.qpv.toLocaleString("en-US")}, GPV {f.me.gpv.toLocaleString("en-US")}{isDirector(f.me.title) && `. Without Director legs: ${ownGroup(f).toLocaleString("en-US")} QPV`}</p>
            <table style={{ minWidth: 0 }}>
              <thead><tr><th>Direct leg</th><th>Title</th><th>QPV</th><th>GPV</th></tr></thead>
              <tbody>{f.legs.map((l, i) => <tr key={i}><td>{l.name}</td><td>{titleWords(l.title)}</td><td>{l.qpv.toLocaleString("en-US")}</td><td>{l.gpv.toLocaleString("en-US")}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        <ActionForm action={addFigures} submit={f ? "Replace the figures" : "Add the figures"} secondary={!!f}>
          <input type="hidden" name="id" value={r.id} />
          <div className="field"><label htmlFor="report">The Excel file</label><input id="report" name="file" type="file" accept=".xlsx" /></div>
          <div className="field"><label htmlFor="who">Their name in the report, or their NeoLife ID</label><input id="who" name="who" defaultValue={f?.name ?? r.name} /></div>
          <div className="field"><label htmlFor="month">Month of the report</label><select id="month" name="month">{months.map((x) => <option key={x}>{x}</option>)}</select></div>
        </ActionForm>
        <p className="sub">The file is not kept. We keep their figures and their direct legs&apos; names and figures. Names and IDs are not put in the prompt.</p>
      </section>

      <section className="card" style={card}>
        <h3>2. Copy the expert prompt</h3>
        {r.goalText
          ? <p className="sub">The goal is already inside the prompt. Copy it, open your AI chat, paste it and send.</p>
          : <p className="notice">We could not read words in that file: it looks like a photo or a scan. Copy the prompt, then attach the same file in your AI chat before you send.</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, margin: "12px 0" }}>
          <CopyText text={prompt} label="Copy the prompt" />
          <a className="btn" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Open Claude</a>
          <a className="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>
        </div>
        <p className="sub">We replaced their name, email, phone number and NeoLife ID where we found them. Other names in the goal stay, and so does everything inside a file you attach. Read the prompt first if the goal is sensitive.</p>
        <details style={{ marginTop: 10 }}><summary className="link">Read the prompt</summary><textarea readOnly aria-label="The prompt" rows={18} value={prompt} style={{ width: "100%", marginTop: 10 }} /></details>
      </section>

      <section className="card" style={card}>
        <h3>3. Paste the AI&apos;s answer</h3>
        <ActionForm key={String(r.answeredAt?.getTime())} action={pasteAnswer} submit={r.letter ? "Replace the letter with this answer" : "Make the letter"} secondary={!!r.letter}>
          <input type="hidden" name="id" value={r.id} />
          <div className="field"><label htmlFor="answer">The whole answer</label><textarea id="answer" name="answer" rows={6} /></div>
        </ActionForm>
      </section>

      {r.letter && (
        <section className="card" style={card}>
          <h3>4. Check the letter and send it</h3>
          {r.analysis && <details open style={{ marginBottom: 16 }}><summary><b>Notes for you only</b> <span className="sub">(never sent)</span></summary><p style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>{r.analysis}</p></details>}
          <p className="sub">AI can be wrong. Check the numbers, dates and names, and change anything that does not sound like you.</p>
          <LetterEditor key={String(r.answeredAt?.getTime())} id={r.id} letter={r.letter} email={r.email} sent={!!r.sentAt} />
        </section>
      )}

      <section className="card" style={card}>
        <details><summary className="link">Delete this goal</summary>
          <p className="sub">Removes the goal text, your notes and the letter from TeamPulse. This cannot be undone.</p>
          <ActionForm action={deleteGoal} submit="Delete this goal" danger><input type="hidden" name="id" value={r.id} /></ActionForm>
        </details>
      </section>
    </>
  );
}
