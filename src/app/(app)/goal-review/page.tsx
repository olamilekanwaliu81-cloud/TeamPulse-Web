import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { RANKS, rankName } from "@/lib/rules";
import { PLAN_YEAR } from "@/lib/plan/goals";
import { reviewsOf } from "@/lib/plan/reviews";
import { dmy } from "@/lib/format";
import { addGoal } from "@/app/actions/goal-review";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Goal advice" };

const card = { marginTop: 16, maxWidth: 760 };

export default async function GoalReviewPage() {
  const me = await requireAdmin();
  const [members, reviews] = await Promise.all([teamMembers(me.teamId), reviewsOf(me.teamId)]);
  const people = members.filter((m) => m.id !== me.id && m.status !== "inactive").sort((a, b) => a.name.localeCompare(b.name));
  const titles = RANKS.map((r, i) => <option key={r.name} value={i}>{r.name}</option>);
  return (
    <>
      <div className="head"><div><h2>Goal advice</h2><p className="sub" style={{ margin: "2px 0 0" }}>Add a {PLAN_YEAR} goal someone sent you. You get an expert prompt for your own AI chat, and its answer becomes a letter you can send. Only you see this page.</p></div></div>
      <section className="card" style={card}>
        <h3>Add a goal</h3>
        <ActionForm action={addGoal} submit="Read the goal">
          <div className="field"><label htmlFor="user">Whose goal is it?</label>
            <select id="user" name="user" defaultValue=""><option value="">Someone not on TeamPulse (type their name below)</option>{people.map((m) => <option key={m.id} value={m.id}>{m.name} ({rankName(m.rank)})</option>)}</select></div>
          <div className="field"><label htmlFor="name">Their name, if not on TeamPulse</label><input id="name" name="name" type="text" maxLength={120} /></div>
          <div className="field"><label htmlFor="email">Their email, if not on TeamPulse (optional)</label><input id="email" name="email" type="email" maxLength={200} /></div>
          <div className="field"><label htmlFor="greeting">How the letter should greet them (optional)</label><input id="greeting" name="greeting" type="text" maxLength={80} placeholder="Mr Ridwan" /></div>
          <div className="field"><label htmlFor="rankNow">Their title now</label><select id="rankNow" name="rankNow" defaultValue=""><option value="">As on TeamPulse</option>{titles}</select></div>
          <div className="field"><label htmlFor="rankWant">Title they want by December {PLAN_YEAR}</label><select id="rankWant" name="rankWant" defaultValue=""><option value="">As written in their goal</option>{titles}</select></div>
          <div className="field"><label htmlFor="file">The goal file (PDF or photo, up to 4 MB)</label><input id="file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" /></div>
          <div className="field"><label htmlFor="text">Or paste the goal as text</label><textarea id="text" name="text" rows={4} /></div>
          <div className="field"><label htmlFor="notes">What you know about them (optional)</label><textarea id="notes" name="notes" rows={3} maxLength={1500} placeholder="What you noticed in the goal, their strengths, what slows them down" /></div>
        </ActionForm>
      </section>
      {reviews.length > 0 && (
        <section className="card" style={card}>
          <h3>Goals you added</h3>
          {reviews.map((r) => (
            <div key={r.id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
              <div><Link className="link" href={`/goal-review/${r.id}`}>{r.name}</Link><br /><span className="sub">{rankName(r.rankNow)} · added {dmy(r.createdAt)}</span></div>
              <span className={`pill ${r.sentAt ? "good" : r.letter ? "acc" : "warn"}`}>{r.sentAt ? "Letter sent" : r.letter ? "Letter ready" : "Waiting for the AI answer"}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
