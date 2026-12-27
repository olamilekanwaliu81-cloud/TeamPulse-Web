import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { teamMembers } from "@/lib/users";
import { BOOK, incentiveEmail, offerOpen } from "@/lib/incentives";
import { RANKS, rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import { sendIncentive, testIncentive } from "@/app/actions/incentives";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Incentives" };

const card = { marginTop: 16, maxWidth: 760 };

export default async function Incentives() {
  const u = await requireAdmin();
  const people = (await teamMembers(u.teamId)).filter((m) => m.role === "member" && m.status === "active");
  const sent = await db()<{ user_id: string; kind: string }[]>`
    select g.user_id, g.kind from goal_mail g join users x on x.id = g.user_id
    where x.team_id = ${u.teamId} and g.year = ${BOOK.year} and g.kind like 'incentive-%'`;
  const had = new Set(sent.map((r) => `${r.user_id} ${r.kind}`));
  const open = offerOpen(realToday());
  const groups = RANKS.map((_, rank) => ({ rank, members: people.filter((m) => m.rank === rank) })).filter((g) => g.members.length);
  return (
    <>
      <div className="head"><div><h2>NeoLife incentives</h2><p className="sub" style={{ margin: "2px 0 0" }}>Each title gets only its own next reward. Nothing is sent until you press Send.</p></div></div>
      {open ? <p className="notice">These figures are from the {BOOK.name}. They end on <b>{BOOK.endsText}</b>.</p>
        : <p className="notice bad">The {BOOK.name} ended on {BOOK.endsText}, so sending is off until the new figures are added.</p>}
      {groups.length === 0 && <section className="card" style={card}><div className="empty">No active members yet.</div></section>}
      {groups.map(({ rank, members }) => {
        const mail = incentiveEmail(rank);
        const waiting = members.filter((m) => !had.has(`${m.id} incentive-${rank}`));
        return (
          <section className="card" style={card} key={rank}>
            <h3>{rankName(rank)}</h3>
            <p className="sub">{members.map((m) => `${m.name}${had.has(`${m.id} incentive-${rank}`) ? " (sent)" : ""}`).join(", ")}</p>
            <details style={{ margin: "10px 0" }}>
              <summary><b>Read the email:</b> {mail.subject}</summary>
              <div style={{ marginTop: 8 }} dangerouslySetInnerHTML={{ __html: mail.html }} />
            </details>
            {open && <>
              <ActionForm action={testIncentive} submit="Send me a test" secondary><input type="hidden" name="rank" value={rank} /></ActionForm>
              {waiting.length > 0 && <ActionForm action={sendIncentive} submit={`Send to ${waiting.length} ${waiting.length === 1 ? "member" : "members"}`}><input type="hidden" name="rank" value={rank} /></ActionForm>}
            </>}
          </section>
        );
      })}
    </>
  );
}
