import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { teamMembers } from "@/lib/users";
import { BOOK, OPEN_TO_ALL, incentiveEmail, offerOpen, offersFor, toReach, whileHolding } from "@/lib/incentives";
import { RANKS, rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import { sendIncentive, setMyTitle, testIncentive } from "@/app/actions/incentives";
import { ActionForm } from "@/components/ActionForm";
import { OfferList } from "@/components/OfferList";

export const metadata = { title: "Incentives" };

const card = { marginTop: 16, maxWidth: 760 };

export default async function Incentives() {
  const u = await requireUser();
  const open = offerOpen(realToday());
  const dates = open ? <p className="notice">These figures are from the {BOOK.name}. They end on <b>{BOOK.endsText}</b>.</p>
    : <p className="notice bad">The {BOOK.name} ended on {BOOK.endsText}. The new figures are not in yet.</p>;

  // A member sees what applies to them now. It moves up with them as their title changes.
  if (u.role !== "admin")
    return (
      <>
        <div className="head"><div><h2>My incentives</h2><p className="sub" style={{ margin: "2px 0 0" }}>What NeoLife offers you as a {rankName(u.rank)}. New ones appear as you move up.</p></div></div>
        {dates}
        <section className="card" style={card}><OfferList offers={offersFor(u.rank)} /></section>
      </>
    );

  const people = (await teamMembers(u.teamId)).filter((m) => m.role === "member" && m.status === "active");
  const sent = await db()<{ user_id: string; kind: string }[]>`
    select g.user_id, g.kind from goal_mail g join users x on x.id = g.user_id
    where x.team_id = ${u.teamId} and g.year = ${BOOK.year} and g.kind like 'incentive-%'`;
  const had = new Set(sent.map((r) => `${r.user_id} ${r.kind}`));
  const groups = RANKS.map((_, rank) => ({ rank, members: people.filter((m) => m.rank === rank) })).filter((g) => g.members.length);
  return (
    <>
      <div className="head"><div><h2>NeoLife incentives</h2><p className="sub" style={{ margin: "2px 0 0" }}>Each title gets only its own next reward. Nothing is sent until you press Send.</p></div></div>
      {dates}
      <section className="card" style={card}>
        <h3>My title</h3>
        <p className="sub">Choose your own NeoLife title, so your next reward is marked below.</p>
        <ActionForm action={setMyTitle} submit="Save my title" secondary>
          <div className="field"><label htmlFor="my-rank">Title</label>
            <select id="my-rank" name="rank" key={u.rank} defaultValue={u.rank}>{RANKS.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}</select></div>
        </ActionForm>
      </section>
      <h3 style={{ marginTop: 24 }}>Send to your team</h3>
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
      <h3 style={{ marginTop: 24 }}>Every incentive, title by title</h3>
      <section className="card" style={card}>
        {RANKS.map((r, rank) => {
          const offers = [...toReach(rank), ...whileHolding(rank)];
          if (!offers.length) return null;
          return (
            <details key={r.name} open={rank === u.rank + 1} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
              <summary><b>{r.name}</b> {rank === u.rank && <span className="pill good">Your title</span>}{rank === u.rank + 1 && <span className="pill warn">Your next step</span>}</summary>
              <OfferList offers={offers} />
            </details>
          );
        })}
        <OfferList offers={[OPEN_TO_ALL]} />
      </section>
    </>
  );
}
