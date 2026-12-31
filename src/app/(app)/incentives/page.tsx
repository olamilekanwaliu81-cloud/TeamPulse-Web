import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { teamMembers } from "@/lib/users";
import { BOOK, incentiveEmail, offerOpen, offersFor, sentKind } from "@/lib/incentives";
import { RANKS, rankName } from "@/lib/rules";
import { realToday } from "@/lib/clock";
import { sendIncentive, setMyTitle, testIncentive } from "@/app/actions/incentives";
import { ActionForm } from "@/components/ActionForm";
import { OfferList } from "@/components/OfferList";

export const metadata = { title: "Incentives" };

const card = { marginTop: 16, maxWidth: 760 };

// The leader's own NeoLife pages. Links only: NeoLife asks for the password on its own site, and TeamPulse never holds it.
const Z = "https://s3.us-east-1.amazonaws.com/static.gnld.com/za/page/common/pdflib";
const NEOLIFE = [
  ["My NeoLife website", "https://shopneolife.com/waliuolamilekan"],
  ["My back office", "https://myoffice.neolife.com/"],
  ["Resource library", "https://myoffice.neolife.com/resources/resourcelist"],
  ["Compensation plan", `${Z}/marketing/2026/CompensationPlan_en.pdf`],
  ["2026 incentives book", `${Z}/incentives/2026/IncentivesBook_ENG_2026_WA.pdf`],
];

export default async function Incentives() {
  // Only the team leader sees this page. Members get the emails the leader sends, nothing on the site.
  const u = await requireAdmin();
  const open = offerOpen(realToday());
  const dates = open ? <p className="notice">These figures are from the {BOOK.name}. They end on <b>{BOOK.endsText}</b>.</p>
    : <p className="notice bad">The {BOOK.name} ended on {BOOK.endsText}. The new figures are not in yet.</p>;

  // Everyone who can be emailed, the leader too: they hold a title like anyone else.
  const people = (await teamMembers(u.teamId)).filter((m) => m.status === "active");
  const sent = await db()<{ user_id: string; kind: string }[]>`
    select g.user_id, g.kind from goal_mail g join users x on x.id = g.user_id
    where x.team_id = ${u.teamId} and g.year = ${BOOK.year} and g.kind like 'incentive-%'`;
  const had = new Set(sent.map((r) => `${r.user_id} ${r.kind}`));
  return (
    <>
      <div className="head"><div><h2>NeoLife incentives</h2><p className="sub" style={{ margin: "2px 0 0" }}>Every title has its own email, with only its own next reward. Nothing is sent until you press Send.</p></div></div>
      {dates}
      <section className="card" style={card}>
        <h3>My NeoLife</h3>
        <p className="sub">Only you see this. You sign in on NeoLife&apos;s own page.</p>
        <ul>{NEOLIFE.map(([label, href]) => <li key={href} style={{ margin: "6px 0" }}><a href={href} target="_blank" rel="noreferrer">{label}</a></li>)}</ul>
      </section>
      <section className="card" style={card}>
        <h3>My title</h3>
        <p className="sub">Choose your NeoLife title, not this month&apos;s status, so you receive the email for it.</p>
        <ActionForm action={setMyTitle} submit="Save my title" secondary>
          <div className="field"><label htmlFor="my-rank">Title</label>
            <select id="my-rank" name="rank" key={u.rank} defaultValue={u.rank}>{RANKS.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}</select></div>
        </ActionForm>
      </section>
      <h3 style={{ marginTop: 24 }}>Send by title</h3>
      {RANKS.map((r, rank) => {
        const mail = incentiveEmail(rank);
        const passed = offersFor(rank).filter((o) => o.passed);
        const holders = people.filter((m) => m.rank === rank);
        const done = (id: string) => had.has(`${id} ${sentKind(rank)}`);
        const waiting = holders.filter((m) => !done(m.id));
        const onlyMe = waiting.length === 1 && waiting[0].id === u.id;
        return (
          <section className="card" style={card} key={r.name}>
            <h3>{r.name} {rank === u.rank && <span className="pill good">Your title</span>}</h3>
            <p className="sub">{holders.length ? holders.map((m) => `${m.id === u.id ? `${m.name} (you)` : m.name}${done(m.id) ? " (sent)" : ""}`).join(", ") : "Nobody holds this title yet."}</p>
            <details style={{ margin: "10px 0" }}>
              <summary><b>Read the email:</b> {mail.subject}</summary>
              <div style={{ marginTop: 8 }} dangerouslySetInnerHTML={{ __html: mail.html }} />
            </details>
            {passed.length > 0 && <details style={{ margin: "10px 0" }}><summary>Events whose dates have passed (not emailed)</summary><OfferList offers={passed} /></details>}
            {open && <>
              <ActionForm action={testIncentive} submit="Send me a test" secondary><input type="hidden" name="rank" value={rank} /></ActionForm>
              {waiting.length > 0 && <ActionForm action={sendIncentive} submit={onlyMe ? "Send to me" : `Send to ${waiting.length} ${waiting.length === 1 ? "person" : "people"}`}><input type="hidden" name="rank" value={rank} /></ActionForm>}
            </>}
          </section>
        );
      })}
    </>
  );
}
