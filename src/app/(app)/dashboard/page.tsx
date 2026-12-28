import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { TZ, realToday, today } from "@/lib/clock";
import { answeredSets, dropOf, teamAnswers } from "@/lib/answers";
import { CI, dmyDay, monthLabel, monthOccs, openToday, parseDay, ymd } from "@/lib/checkins";
import { teamMembers, teamName } from "@/lib/users";
import { RANKS, firstName, pvText, rankName } from "@/lib/rules";
import { monthStatus } from "@/lib/ranks";
import { ago } from "@/lib/format";
import { Avatar } from "@/components/Avatar";
import { MyGoal } from "@/components/MyGoal";
import { Icon } from "@/components/Icons";
import { ColumnChart, Donut, PanelTitle, RankLadder, StatCard, StatusPill, WeekPanel, greeting } from "@/components/ui";
import { KEY_COLOR } from "@/lib/calendar";
import { ResendButton } from "@/components/ResendButton";
import { dismissals, monthAnswers, monthStats, recommendations } from "@/lib/stats";
import { teamClaims } from "@/lib/claims";
import { latestMailStatus, mailProblem, notDelivered, WELCOME_SUBJECT } from "@/lib/mail";
import { confirmRank, dismissRank } from "@/app/actions/ranks";
import { remindMember } from "@/app/actions/checkins";
import { SendButton } from "@/components/SendButton";
import { nudgeKind } from "@/lib/reminders";
import { tallies, teamMail } from "@/lib/mail-stats";
import { pct as pctOf } from "@/lib/mail-kinds";

export const metadata = { title: "Dashboard" };
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export default async function Dashboard() {
  const u = await requireAdmin();
  const T = await today();
  // Everything that does not depend on anything else is asked together, in one round trip to the database.
  const { y, m: mo } = parseDay(T);
  const occs = monthOccs(T), due = occs.filter((o) => o.open <= T);
  const paidOcc = occs.find((o) => o.key === "paid")!;
  const openNow = openToday(T).map((o) => o.id); // a question from last month can still be open
  const [all, team, done, earn, counts, paidAnswers, mailItems, allClaims, feed, nudges] = await Promise.all([
    teamMembers(u.teamId), teamName(u.teamId), answeredSets(u.teamId, [...new Set([...occs.map((o) => o.id), ...openNow])]),
    teamAnswers(u.teamId, "earn", ymd(y, mo - 4, 1)),
    db()<{ month: string; n: string }[]>`
      select month::text as month, count(*) as n from checkin_answers where team_id = ${u.teamId} and month >= ${ymd(y, mo - 4, 1)} group by month`,
    teamAnswers(u.teamId, "paid", paidOcc.month),
    teamMail(u.teamId, 30), teamClaims(u.teamId),
    db()<{ id: string; kind: string; who: string; by: string | null; data: { to?: number }; created_at: Date }[]>`
      select id, kind, who, by, data, created_at from feed where team_id = ${u.teamId} order by created_at desc limit 6`,
    db()<{ user_id: string; occ: string }[]>`
      select c.user_id, c.occ from checkin_mail c join users m on m.id = c.user_id where m.team_id = ${u.teamId} and c.kind = ${nudgeKind(T)}`,
    monthAnswers(u.teamId, T), dismissals(u.teamId), // started now; read further down
  ]);
  const members = all.filter((m) => m.id !== u.id);
  const invited = members.filter((m) => m.status === "invited");
  const inactive = members.filter((m) => m.status === "inactive");
  const active = members.filter((m) => m.status === "active");
  const byId = new Map(all.map((m) => [m.id, m]));

  const dueOf = (m: (typeof active)[number]) => due.filter((o) => o.close >= realToday(m.joinedAt));
  const per = new Map(active.map((m) => [m.id, dueOf(m).filter((o) => done.get(m.id)?.has(o.id)).length]));
  const slots = active.reduce((s, m) => s + dueOf(m).length, 0), got = [...per.values()].reduce((a, b) => a + b, 0);
  const pct = slots ? Math.round((got / slots) * 100) : 0;
  const late = active.filter((m) => (per.get(m.id) ?? 0) < dueOf(m).length);
  const reminded = new Set(nudges.map((n) => `${n.user_id}:${n.occ}`));

  const income = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 4 + i, 1)), key = ymd(d.getUTCFullYear(), d.getUTCMonth(), 1);
    return { label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), value: earn.filter((a) => a.month === key && typeof a.answers.earn === "number").reduce((s, a) => s + (a.answers.earn as number), 0) };
  });
  const activity = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 4 + i, 1)), key = ymd(d.getUTCFullYear(), d.getUTCMonth(), 1);
    return { label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), value: Number(counts.find((c) => c.month.slice(0, 10) === key)?.n ?? 0) };
  });
  const drops = earn.map((a) => ({ a, d: dropOf(a) })).filter((x) => x.d && x.d.date >= T).sort((p, q) => (p.d!.date < q.d!.date ? -1 : 1));
  const unpaid = paidAnswers.filter((a) => a.answers.paid === false && a.occ === paidOcc.id);

  const mailTotals = tallies(mailItems)[0];
  const [welcome, stats] = await Promise.all([latestMailStatus(invited.map((m) => m.email), WELCOME_SUBJECT), monthStats(u.teamId, all, T)]);
  const unsent = invited.filter((m) => notDelivered(welcome.get(m.email.toLowerCase())?.status));
  const recs = await recommendations(u.teamId, all, stats);
  const claims = allClaims.filter((c) => c.state === "review" || c.state === "ready");
  const st = (id: string) => { const m = byId.get(id)!, s = stats.get(id); return monthStatus({ role: m.role, rank: m.rank, ppv: s?.ppv ?? null, qpv: s?.qpv ?? null }); };
  const qualified = active.filter((m) => st(m.id).state === "qualified").length;
  const titleOnly = active.filter((m) => { const s = st(m.id); return s.state === "title_only" && !s.noPpv; }).length;
  const pending = active.filter((m) => st(m.id).state === "unreported").length; // nothing confirmed on the 28th yet
  const noBonus = active.length - qualified - titleOnly - pending; // confirmed under 100 PPV
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date()));
  const progress = occs.map((o) => {
    const elig = active.filter((m) => o.close >= realToday(m.joinedAt));
    const n = elig.filter((m) => done.get(m.id)?.has(o.id)).length;
    return { o, open: o.open <= T, pct: o.open <= T && elig.length ? Math.round((n / elig.length) * 100) : 0 };
  });
  const attention = recs.length > 0 || claims.length > 0 || invited.length > 0;

  return (
    <>
      <div className="hello">
        <div className="greet"><h1>{greeting(hour)}, {firstName(u.name)}! 👋</h1><p>{team} · here is what is happening with your team in {monthLabel(y, mo)}.</p></div>
        <Link className="btn primary" href="/team/add">Add a member</Link>
      </div>

      {unsent.length > 0 && (
        <div className="notice bad" role="alert">
          <b>{unsent.length === 1 ? "1 welcome email did not go out." : `${unsent.length} welcome emails did not go out.`}</b>
          <p style={{ margin: "4px 0 0" }}>{mailProblem(welcome.get(unsent[0].email.toLowerCase())?.status, welcome.get(unsent[0].email.toLowerCase())?.error)} Find them under &quot;Invited, no login yet&quot; below and press Resend once it is fixed.</p>
        </div>
      )}

      <MyGoal userId={u.id} />

      {members.length === 0 ? (
        <section className="card" style={{ maxWidth: 680 }}>
          <h3>Get started</h3>
          <ol className="start">
            <li><span className="n">1</span><div><b>Your account is ready</b><div className="sub">You are signed in as team leader. Your TeamPulse ID is <span className="mono">{u.tpId}</span>.</div></div><span className="pill good">Done</span></li>
            <li><span className="n">2</span><div><b>Add your first member</b><div className="sub">Enter their name, NeoLife ID, sponsor and first order. They get their own ID and an email to create their login.</div></div><Link className="btn sm primary" href="/team/add">Add a member</Link></li>
            <li><span className="n">3</span><div><b>They answer the monthly check-ins</b><div className="sub">Questions open 2 days before the 10th, 14th, 15th, 25th and 28th. Their answers fill this page.</div></div></li>
          </ol>
        </section>
      ) : (
        <>
          <div className="statrow">
            <StatCard icon="users" tone="blue" label="Team members" value={members.length} note={`${active.length} active · ${invited.length} invited${inactive.length ? ` · ${inactive.length} inactive` : ""}`} />
            <StatCard icon="circleCheck" tone="green" label="Qualified this month" value={qualified} note={`${titleOnly} title only · ${noBonus} no bonus`} />
            <StatCard icon="clock" tone="orange" label="Check-in completion" value={`${pct}%`} note="Target 75 to 80%" />
            <StatCard icon="star" tone="purple" label="Waiting for you" value={recs.length + claims.length} note={`${recs.length} rank-ups · ${claims.length} sign-ups`} />
          </div>

          <p className="rule"><b>How the month works:</b> a title is earned once and kept. <b>Qualified</b> means 100 PPV and the QPV of the title that month. With 100 PPV but less QPV, the member is <b>Title only</b>: they keep the title and earn the bonus level their QPV reaches (a Senior Manager with 500 to 999 QPV earns 5%). Under <b>100 PPV</b> there is <b>no bonus and no status</b>, but the title stays.</p>

          {attention && (
            <div className="dgrid">
              {recs.length > 0 && (
                <section className="card c4"><PanelTitle>Rank-up recommendations</PanelTitle>
                  <div className="rows">{recs.map((r) => (
                    <div className="row" key={r.user.id}>
                      <div className="grow"><div className="name">{r.user.name}</div>
                        <div className="sub">PPV {r.stat.ppv} · QPV {r.stat.qpv?.toLocaleString("en-US")} reaches {RANKS[r.to].name}. System shows {r.stat.sysQpv.toLocaleString("en-US")}.</div></div>
                      <form action={confirmRank}><input type="hidden" name="id" value={r.user.id} /><button className="btn sm primary" type="submit">Confirm</button></form>
                      <form action={dismissRank}><input type="hidden" name="id" value={r.user.id} /><button className="btn sm" type="submit">Dismiss</button></form>
                    </div>))}</div>
                </section>
              )}
              {claims.length > 0 && (
                <section className="card c4"><PanelTitle href="/signups" link="Review">Reported sign-ups</PanelTitle>
                  <div className="rows">{claims.slice(0, 4).map((c) => (
                    <div className="row" key={c.id}><div className="grow"><div className="name">{byId.get(c.byUser)?.name ?? "Someone"} reports {c.count}</div><div className="sub">{c.state === "ready" ? "Details received" : "Waiting for your review"}</div></div></div>))}</div>
                </section>
              )}
              {invited.length > 0 && (
                <section className="card c4"><PanelTitle>Invited, no login yet</PanelTitle>
                  <div className="rows">{invited.map((m) => { const mail = welcome.get(m.email.toLowerCase()); return (
                    <div className="row" key={m.id}>
                      <div className="grow"><div className="name">{m.name}</div><div className="sub">Added {ago(m.joinedAt)} · {m.tpId}{m.firstPv != null ? ` · first order ${m.firstPv} PV` : ""}</div>
                        {mail && (notDelivered(mail.status)
                          ? <div className="sub" style={{ color: "var(--bad)", fontWeight: 600 }}>Welcome email not delivered. Give them their ID yourself, or resend.</div>
                          : <div className="sub">Welcome email sent {ago(mail.at)}</div>)}</div>
                      <ResendButton memberId={m.id} />
                    </div>); })}</div>
                </section>
              )}
            </div>
          )}

          {inactive.length > 0 && (
            <section className="card" style={{ marginBottom: 16 }}>
              <PanelTitle>Inactive members <span className="pill">{inactive.length} inactive</span></PanelTitle>
              <div className="rows">{inactive.map((m) => (
                <div className="row" key={m.id}>
                  <div className="grow"><Link className="who" href={`/team/${m.id}`} style={{ color: "inherit", textDecoration: "none" }}><Avatar user={m} /><div><div style={{ fontWeight: 700 }}>{m.name} <span className="pill">Inactive</span></div><div className="mono sub">{m.tpId}</div></div></Link></div>
                  <Link className="btn sm" href={`/team/${m.id}`}>Open</Link>
                </div>))}</div>
              <p className="hint" style={{ marginTop: 8 }}>They cannot sign in and get no check-in emails. Open a member to make them active again.</p>
            </section>
          )}

          <div className="dgrid">
            <section className="card c4"><PanelTitle href="/checkins" link="">Check-in progress</PanelTitle>
              {progress.map(({ o, open, pct: p }) => (
                <div className="pbar" key={o.id}>
                  <span className="pi" style={{ background: `color-mix(in srgb, ${KEY_COLOR[o.key]} 16%, white)`, color: KEY_COLOR[o.key] }}><Icon name="circleCheck" /></span>
                  <div className="pm"><div className="pn">{CI[o.key].title}<span>{open ? `${p}%` : `Opens ${dmyDay(o.open).replace(/ \d{4}$/, "")}`}</span></div>
                    <div className="track"><i style={{ width: `${p}%`, background: KEY_COLOR[o.key] }} /></div></div>
                </div>
              ))}
            </section>
            <section className="card c4"><PanelTitle>Team this month</PanelTitle>
              <Donut label="active members" total={active.length}
                parts={[{ value: qualified, color: "var(--green)", label: "Qualified" }, { value: titleOnly, color: "var(--orange)", label: "Title only" }, { value: noBonus, color: "#F27A7A", label: "No bonus (confirmed PPV under 100)" }, { value: pending, color: "var(--purple)", label: "Waiting for confirmation" }]} />
            </section>
            <section className="card c4"><PanelTitle>This week</PanelTitle><WeekPanel today={T} /></section>
          </div>
          <section className="card"><PanelTitle>The stages</PanelTitle><p className="sub" style={{ margin: "-6px 0 10px" }}>What each stage needs every month to be Qualified, and the bonus level it earns.</p><RankLadder /></section>

          <div className="dgrid">
            <section className="card c6"><PanelTitle href="/team" link="View all">Team members</PanelTitle>
              {active.slice(0, 6).map((m) => (
                <div className="mrow" key={m.id}>
                  <Avatar user={m} />
                  <div className="grow"><b>{m.name}</b><small>{rankName(m.rank)} · {stats.get(m.id)?.ppv != null ? `${stats.get(m.id)!.ppv} PPV` : stats.get(m.id)?.ppvPlan != null ? `${stats.get(m.id)!.ppvPlan} PPV planned` : "no PPV yet"}</small></div>
                  <StatusPill s={st(m.id)} />
                </div>
              ))}
              {active.length === 0 && <p className="sub">Active members appear here once they create their login.</p>}
            </section>
            <section className="card c6"><PanelTitle>Check-in answers by month</PanelTitle><ColumnChart data={activity} /></section>
          </div>

          <div className="dgrid">
            <section className="card c4"><PanelTitle>Not fully replied</PanelTitle>
              {!due.length ? <p className="sub">The first question of the month opens on {dmyDay(occs[0].open)}.</p>
                : late.length ? (
                <div className="rows">{late.map((m) => {
                  const waiting = openNow.filter((id) => !done.get(m.id)?.has(id)); // what a reminder would be about
                  const isReminded = waiting.length > 0 && waiting.every((id) => reminded.has(`${m.id}:${id}`));
                  return (
                    <div className="row" key={m.id}>
                      <div className="grow"><div className="name">{m.name}</div><div className="sub">{per.get(m.id) === 0 ? "No answers yet" : `${per.get(m.id)} of ${dueOf(m).length} answered`}{isReminded ? " · reminded today" : ""}</div></div>
                      {waiting.length ? <SendButton action={remindMember} memberId={m.id} label="Remind" sentLabel="Reminded ✓" done={isReminded} />
                        : <span className="hint">Nothing open to remind</span>}
                    </div>); })}</div>
              ) : <p className="sub">Everyone has replied.</p>}
            </section>
            <section className="card c4"><PanelTitle href="/emails" link="Details">Email activity · 30 days</PanelTitle>
              {mailTotals.sent === 0 ? <p className="sub">No emails sent yet.</p> : (
                <div className="kv"><div><div className="k">Sent</div><div className="v">{mailTotals.sent}</div></div>
                  <div><div className="k">Opened</div><div className="v">{pctOf(mailTotals.opened, mailTotals.sent)}</div></div>
                  <div><div className="k">Clicked</div><div className="v">{pctOf(mailTotals.clicked, mailTotals.sent)}</div></div></div>
              )}
            </section>
            <section className="card c4"><PanelTitle>Not paid</PanelTitle>
              {unpaid.length ? <div className="rows">{unpaid.map((a) => { const m = byId.get((a as { userId: string }).userId); return m ? <div className="row" key={a.occ + m.id}><div className="grow"><div className="name">{m.name}</div><div className="sub">Monthly responsibility not paid yet</div></div></div> : null; })}</div>
                : <p className="sub">{paidOcc.open > T ? `Asked from ${dmyDay(paidOcc.open)}.` : "No one has said they are unpaid."}</p>}
            </section>
            <section className="card c4"><PanelTitle>Money dropping soon</PanelTitle>
              {drops.length ? <div className="rows">{drops.slice(0, 6).map(({ a, d }) => { const m = byId.get((a as { userId: string }).userId); return m ? <div className="row" key={a.occ + m.id}><Avatar user={m} /><div className="grow"><div className="name">{m.name}</div><div className="sub">{money(d!.amount)} on {dmyDay(d!.date)}</div></div></div> : null; })}</div>
                : <p className="sub">No payouts reported yet.</p>}
            </section>
          </div>

          <div className="dgrid">
            <section className="card c6"><PanelTitle>Team income by month</PanelTitle><p className="sub" style={{ margin: "-6px 0 8px" }}>Team total in USD, from the 10th check-ins.</p><ColumnChart data={income} format={money} /></section>
            <section className="card c6"><PanelTitle>Team feed</PanelTitle>
              {feed.length ? feed.map((f) => {
                const who = byId.get(f.who), by = f.by ? byId.get(f.by) : null;
                return who ? (
                  <div className="mrow" key={f.id}>
                    <Avatar user={who} />
                    <div className="grow"><b>{f.kind === "rank" ? `${who.name} is now ${RANKS[f.data?.to ?? who.rank].name}` : `${who.name} joined the team`}</b><small>{f.kind === "join" && by ? `Sponsored by ${by.name} · ` : ""}{ago(f.created_at)}</small></div>
                    <span className="pill acc">{rankName(who.rank)}</span>
                  </div>) : null;
              }) : <p className="sub">New members appear here.</p>}
            </section>
          </div>

          <section className="card">
            <PanelTitle>Team this month</PanelTitle>
            <p className="sub" style={{ margin: "-6px 0 10px" }}>Select a name for their answers and history. &quot;System&quot; is the QPV worked out from the members added here. Customers outside the system explain most gaps.</p>
            <div className="scroll"><table className="cards">
              <thead><tr><th>Member</th><th>Title</th><th>This month</th><th className="num">PPV</th><th className="num">QPV</th><th className="num">System</th><th className="num">Income</th><th>Monthly</th><th>Replies</th></tr></thead>
              <tbody>{active.map((m) => { const s = stats.get(m.id)!; const d = dueOf(m).length;
                return (<tr key={m.id} className="click">
                  <td><Link className="who" href={`/team/${m.id}`} style={{ color: "inherit", textDecoration: "none" }}><Avatar user={m} /><div><div style={{ fontWeight: 700 }}>{m.name}</div><div className="mono sub">{m.tpId}</div></div></Link></td>
                  <td data-label="Title"><span className={`pill ${m.rank >= 1 ? "acc" : ""}`}>{rankName(m.rank)}</span></td>
                  <td data-label="This month"><StatusPill s={st(m.id)} /></td>
                  <td data-label="PPV" className="num">{pvText(s.ppv, s.ppvPlan)}</td>
                  <td data-label="QPV" className="num">{pvText(s.qpv, s.qpvPlan)}</td>
                  <td data-label="System" className="num">{s.sysQpv.toLocaleString("en-US")}</td>
                  <td data-label="Income" className="num">{s.earn === "none" ? "None yet" : typeof s.earn === "number" ? money(s.earn) : "—"}</td>
                  <td data-label="Monthly">{s.paid === true ? <span className="pill good">Paid</span> : s.paid === false ? <span className="pill bad">Not paid</span> : <span className="sub">—</span>}</td>
                  <td data-label="Replies">{d ? `${per.get(m.id) ?? 0}/${d}` : "—"}</td>
                </tr>); })}</tbody>
            </table></div>
          </section>
        </>
      )}
    </>
  );
}
