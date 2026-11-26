import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { scopeFor, teamMembers, userById } from "@/lib/users";
import { firstName, pvText, rankName } from "@/lib/rules";
import { downlineOf, monthStatus, statusText } from "@/lib/ranks";
import { StatusPill } from "@/components/ui";
import { ago, dmy } from "@/lib/format";
import { Avatar } from "@/components/Avatar";
import { changeSponsor, deactivateMember, reactivateMember, removeMember } from "@/app/actions/team";
import { ActionForm } from "@/components/ActionForm";
import { ResetPasswordButton } from "@/components/ResetPasswordButton";
import { answersOf, summarize } from "@/lib/answers";
import { rankHistory, monthStats } from "@/lib/stats";
import { today } from "@/lib/clock";
import { latestMailStatus, notDelivered, WELCOME_SUBJECT } from "@/lib/mail";
import { ResendButton } from "@/components/ResendButton";
import { MailNotice } from "@/components/MailNotice";
import { CI, dmyDay, monthLabel, parseDay } from "@/lib/checkins";

export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const m = await userById(id);
  if (!m || m.teamId !== viewer.teamId) notFound();
  const T = await today();
  // Ask for everything this page needs together. Only the checks below need to wait for the team list.
  const [all, history, ranks, stat, mail] = await Promise.all([
    teamMembers(viewer.teamId),
    m.status === "invited" ? Promise.resolve([]) : answersOf(m.id),
    rankHistory(m.id),
    teamMembers(viewer.teamId).then((people) => monthStats(viewer.teamId, people, T)).then((s) => s.get(m.id)),
    viewer.role === "admin" && m.status === "invited" ? latestMailStatus([m.email], WELCOME_SUBJECT).then((r) => r.get(m.email.toLowerCase())) : Promise.resolve(undefined),
  ]);
  if (m.id !== viewer.id && !scopeFor(viewer, all).some((x) => x.id === m.id)) notFound(); // outside the viewer's downline
  const sponsor = all.find((x) => x.id === m.sponsorId);
  const admin = viewer.role === "admin";
  const direct = all.filter((x) => x.sponsorId === m.id);
  const below = downlineOf(all, m.id);
  // Who may sponsor them: anyone in the team except themselves, their own downline and inactive people (the current sponsor stays listed).
  const choices = all.filter((x) => x.id !== m.id && !below.has(x.id) && (x.status !== "inactive" || x.id === m.sponsorId))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="head"><div><h2>{m.name}</h2><p className="sub" style={{ margin: "2px 0 0" }}>{rankName(m.rank)} · {m.status === "invited" ? "Invited, no login yet" : m.status === "inactive" ? "Inactive" : "Active"}</p></div>
        <Link className="btn" href="/team">Back to team</Link></div>
      {mail && notDelivered(mail.status) && <MailNotice memberId={m.id} email={m.email} status={mail.status} error={mail.error} />}
      <section className="card" style={{ marginTop: 12, maxWidth: 720 }}>
        <div className="inline"><Avatar user={m} size="lg" /><div><b>{m.name}</b><div className="sub">TeamPulse ID <span className="mono">{m.tpId}</span> · NeoLife ID <span className="mono">{m.neoId}</span></div></div></div>
        <div className="kv" style={{ marginTop: 16 }}>
          <div><div className="k">Sponsor</div><div className="v">{sponsor?.name ?? "—"}</div></div>
          <div><div className="k">Joined</div><div className="v">{dmy(m.joinedAt)}</div></div>
          <div><div className="k">First order</div><div className="v">{m.firstPv != null ? `${m.firstPv} PV` : "—"}</div></div>
          <div><div className="k">PPV this month</div><div className="v">{pvText(stat?.ppv, stat?.ppvPlan)}</div></div>
          <div><div className="k">QPV confirmed / system</div><div className="v">{pvText(stat?.qpv, stat?.qpvPlan)} / {(stat?.sysQpv ?? 0).toLocaleString("en-US")}</div></div>
          <div><div className="k">City</div><div className="v">{m.city || "—"}</div></div>
          {admin && <div><div className="k">Email</div><div className="v">{m.email}</div></div>}
          {admin && <div><div className="k">Phone</div><div className="v">{m.phone || "—"}</div></div>}
        </div>
        {m.status === "active" && (() => { const ms = monthStatus({ role: m.role, rank: m.rank, ppv: stat?.ppv ?? null, qpv: stat?.qpv ?? null }), tx = statusText({ rank: m.rank, ppv: stat?.ppv ?? null, qpv: stat?.qpv ?? null }, ms);
          return <p className="rule" style={{ marginTop: 14 }}><StatusPill s={ms} /> <b>{tx.headline}.</b> {tx.detail}</p>; })()}
        {stat?.compressed && all.some((x) => x.sponsorId === m.id) && (
          <p className="rule" style={{ marginTop: 14 }}><b>Their team counts under {all.find((x) => x.id === stat.effSponsor)?.name ?? "the team leader"} this month.</b> {m.status === "inactive" ? "They are inactive" : "They do not qualify as a Distributor this month (no 100 PPV)"}, so the people they sponsored sit under their upline until they qualify again.</p>
        )}
        {m.bio && <p className="sub" style={{ marginTop: 14 }}>{m.bio}</p>}
        {admin && m.id !== viewer.id && (<>
          <div className="inline" style={{ marginTop: 18 }}>
            {m.status === "invited" && <ResendButton memberId={m.id} label="Resend welcome email" className="btn primary" />}
            {m.status === "active" && <ResetPasswordButton memberId={m.id} />}
            {m.role === "member" && m.status !== "inactive" && <form action={deactivateMember}><input type="hidden" name="id" value={m.id} /><button className="btn" type="submit">Make inactive</button></form>}
            {m.role === "member" && m.status === "inactive" && <form action={reactivateMember}><input type="hidden" name="id" value={m.id} /><button className="btn primary" type="submit">Make active again</button></form>}
          </div>
          {m.status === "invited" && mail && !notDelivered(mail.status) && <p className="hint" style={{ marginTop: 8 }}>Welcome email last sent {ago(mail.at)}.</p>}
          {m.role === "member" && m.status !== "inactive" && <p className="hint" style={{ marginTop: 8 }}>Making someone inactive stops them signing in and from getting check-in emails. Nothing is deleted and you can bring them back.</p>}
          {m.role === "member" && m.status === "inactive" && <p className="hint" style={{ marginTop: 8 }}>This person cannot sign in and gets no check-in emails. Their records are kept.</p>}
        </>)}
      </section>
      {admin && m.id !== viewer.id && m.role === "member" && (
        <section className="card" style={{ marginTop: 16, maxWidth: 720 }}>
          <h3>Sponsor and downline</h3>
          <p className="sub">{sponsor ? <>Sponsored by <b>{sponsor.name}</b>.</> : "No sponsor is set."} {direct.length ? `${firstName(m.name)} sponsors ${direct.length} ${direct.length > 1 ? "people" : "person"} directly (${below.size} in the whole downline):` : `${firstName(m.name)} has not sponsored anyone yet.`}</p>
          {direct.length > 0 && <div className="rows" style={{ marginBottom: 14 }}>{direct.map((x) => (
            <div className="row" key={x.id}><div className="grow"><Link href={`/team/${x.id}`}><b>{x.name}</b></Link><div className="sub mono">{x.tpId}</div></div>
              <Link className="btn sm" href={`/team/${x.id}`}>Open</Link></div>))}</div>}
          <ActionForm action={changeSponsor} submit="Change sponsor" secondary>
            <input type="hidden" name="id" value={m.id} />
            <div className="field"><label htmlFor="sp-s">Correct sponsor</label>
              <select id="sp-s" key={m.sponsorId ?? ""} name="sponsor" defaultValue={m.sponsorId ?? ""}>
                {!m.sponsorId && <option value="">Choose a sponsor</option>}
                {choices.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.tpId}{x.role === "admin" ? " · team leader" : x.status === "inactive" ? " · inactive" : ""}</option>)}
              </select>
              <span className="hint">Use this to fix a mistake. {below.size > 0 ? "Their downline moves with them. " : ""}The network tree and team QPV update straight away.</span></div>
          </ActionForm>
        </section>
      )}
      {admin && m.id !== viewer.id && m.role === "member" && (
        <section className="card" style={{ marginTop: 16, maxWidth: 720 }}>
          <h3>Remove from the team</h3>
          <p className="sub">For someone who is no longer active. This deletes {m.name} from the database for good: their details, check-in answers and emails.
            {all.some((x) => x.sponsorId === m.id) ? ` The people they sponsored move up to ${sponsor?.name ?? "you"}.` : ""} Past months of their upline&apos;s team numbers may change. This cannot be undone.</p>
          <ActionForm action={removeMember} submit="Remove permanently" danger>
            <input type="hidden" name="id" value={m.id} />
            <div className="field"><label htmlFor="rm-c">Type their TeamPulse ID ({m.tpId}) to confirm</label><input id="rm-c" name="confirm" type="text" autoComplete="off" /></div>
          </ActionForm>
        </section>
      )}
      <section className="card" style={{ marginTop: 16, maxWidth: 720 }}>
        <h3>Rank history</h3>
        {ranks.length === 0 ? <p className="sub">No rank changes yet.</p> : <div className="rows">{ranks.map((r) => <div className="row" key={r.id}><div className="grow">{rankName(r.from)} to <b>{rankName(r.to)}</b></div><span className="sub">{dmy(r.at)}</span></div>)}</div>}
      </section>
      <section className="card" style={{ marginTop: 16, maxWidth: 720 }}>
        <h3>Check-in answers</h3>
        {history.length === 0 ? <p className="sub">No answers yet.</p> : history.map((a) => (
          <div className="row" key={a.occ} style={{ alignItems: "flex-start" }}>
            <div className="grow"><div className="name">{CI[a.key].title} <span className="sub">· {monthLabel(parseDay(a.month).y, parseDay(a.month).m)} {parseDay(a.month).y}</span></div>
              <div className="sub">{summarize(a)}</div></div>
            <span className="sub">{dmyDay(a.answeredAt.toISOString().slice(0, 10))}</span>
          </div>
        ))}
      </section>
    </>
  );
}
