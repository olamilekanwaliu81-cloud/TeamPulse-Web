import { requireUser } from "@/lib/auth";
import { rankName } from "@/lib/rules";
import { teamMembers, teamName, scopeFor } from "@/lib/users";
import { TZ, realToday, today } from "@/lib/clock";
import { Icon } from "@/components/Icons";
import { answeredSets } from "@/lib/answers";
import { CI, dmyDay, monthLabel, openToday, parseDay, teamLine } from "@/lib/checkins";
import { teamClaims, claimsBy } from "@/lib/claims";
import { newApplications } from "@/lib/applications";
import { conversations, unreadForMember } from "@/lib/messages";
import { dismissals, monthAnswers, monthStats, recommendations } from "@/lib/stats";
import { rankName as rn } from "@/lib/rules";
import { Brand } from "@/components/AuthShell";
import { NavLinks, type NavItem } from "@/components/NavLinks";
import { TopBar, type Notice } from "@/components/TopBar";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const T = await today();
  const open = openToday(T);
  const admin = u.role === "admin";
  // Everything the side menu needs is asked together, in one round trip. The page below asks for the same things, and the
  // cached versions hand it the same answers without going back to the database.
  const [team, all, answered, allClaims, apps] = await Promise.all([
    teamName(u.teamId), teamMembers(u.teamId), answeredSets(u.teamId, open.map((o) => o.id)),
    admin ? teamClaims(u.teamId) : Promise.resolve([]), admin ? newApplications(u.teamId) : Promise.resolve([]),
    admin ? monthAnswers(u.teamId, T) : null, admin ? dismissals(u.teamId) : null, // started now, read below
  ]);
  const mine = scopeFor(u, all);
  const active = mine.filter((m) => m.status === "active" && m.role === "member");

  const notices: Notice[] = [];
  const talks = admin ? (await conversations(u.teamId)).filter((t) => t.unread > 0) : [];
  const unread = admin ? talks.reduce((n, t) => n + t.unread, 0) : await unreadForMember(u.id);
  for (const t of talks) notices.push({ kind: "signup", title: `${all.find((m) => m.id === t.memberId)?.name ?? "Someone"} sent you a message`, sub: "Tap to read and reply", href: `/messages/${t.memberId}` });
  if (!admin && unread) notices.push({ kind: "signup", title: "Your team leader sent you a message", sub: "Tap to read and reply", href: `/messages/${u.id}` });
  const claims = allClaims.filter((c) => c.state === "review" || c.state === "ready");
  if (u.role === "admin") {
    for (const a of apps) notices.push({ kind: "signup", title: `${a.name} filled in the sign-up form`, sub: "Choose the sponsor and register them", href: "/signups" });
    for (const c of claims) {
      const by = all.find((m) => m.id === c.byUser);
      notices.push({ kind: "signup", title: `${by?.name ?? "Someone"} reported ${c.count} new sign-up${c.count > 1 ? "s" : ""}`, sub: c.state === "ready" ? "Details received. Ready to add." : "Waiting for your review", href: "/signups" });
    }
    const recs = await recommendations(u.teamId, all, await monthStats(u.teamId, all, T));
    for (const r of recs) notices.push({ kind: "rank", title: `${r.user.name} may be ready for ${rn(r.to)}`, sub: `PPV ${r.stat.ppv} · QPV ${r.stat.qpv}`, href: "/dashboard" });
    for (const m of mine.filter((x) => x.status === "invited"))
      notices.push({ kind: "invite", title: `${m.name} has not created a login yet`, sub: `ID ${m.tpId}`, href: "/dashboard" });
    for (const o of open) {
      const late = active.filter((m) => !answered.get(m.id)?.has(o.id)).length;
      if (late) notices.push({ kind: "checkin", title: `${late} member${late > 1 ? "s have" : " has"} not answered "${CI[o.key].title}"`, sub: `Closes ${dmyDay(o.close)}`, href: "/dashboard" });
    }
  } else {
    for (const c of (await claimsBy(u.id)).filter((x) => x.state === "details_asked"))
      notices.push({ kind: "signup", title: "Your team leader needs details of your new sign-up", sub: "Tap to send them", href: `/signups/${c.id}/details` });
    for (const o of open)
      if (!answered.get(u.id)?.has(o.id)) notices.push({ kind: "checkin", title: `${CI[o.key].title} is open`, sub: `Answer by ${dmyDay(o.close)}`, href: `/checkins?key=${o.key}` });
  }

  const nav: NavItem[] = u.role === "admin"
    ? [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }, { href: "/team", label: "Team", icon: "team" }, { href: "/records", label: "Records", icon: "checkins" }, { href: "/plan", label: "2027 Plan", icon: "star" }, { href: "/incentives", label: "Incentives", icon: "star" }, { href: "/messages", label: "Messages", icon: "mail", badge: unread }, { href: "/signups", label: "Sign-ups", icon: "signups", badge: claims.length + apps.length }, { href: "/profile", label: "Settings", icon: "profile" }]
    : [{ href: "/home", label: "Home", icon: "dashboard" }, { href: "/checkins", label: "Check-ins", icon: "checkins" }, { href: "/records", label: "My records", icon: "checkins" }, { href: "/plan", label: "2027 Plan", icon: "star" }, { href: "/incentives", label: "Incentives", icon: "star" }, { href: "/messages", label: "Messages", icon: "mail", badge: unread }, { href: "/signups", label: "Report a sign-up", icon: "signups" }, ...(u.rank >= 2 ? [{ href: "/team", label: "My team", icon: "team" } as NavItem] : []), { href: "/profile", label: "My profile", icon: "profile" }];

  const canSearch = u.role === "admin" || u.rank >= 2;
  const { y, m } = parseDay(T);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  return (
    <div className="shell">
      <aside className="side">
        <Brand />
        <NavLinks items={nav} />
        <div className="cyclecard"><span className="cc-ic"><Icon name="calendar" /></span>This month<b>1 {MONTHS[m]} – {last} {MONTHS[m]} {y}</b>NeoLife counts PV by the normal calendar month. Every month you need 100 PPV and your title&apos;s QPV to stay qualified.<br /><br />{teamLine(T, monthLabel)}</div>
      </aside>
      <div className="content">
        <header className="top">
          {canSearch ? (
            <form className="search" action="/team" role="search">
              <Icon name="search" />
              <input name="q" type="search" placeholder="Search members or IDs" aria-label="Search members" />
            </form>
          ) : <span className="search" style={{ visibility: "hidden" }} />}
          <TopBar
            clock={{ today: T, tz: TZ, isTest: T !== realToday() }}
            notices={notices}
            person={{ id: u.id, name: u.name, photo: u.photo, tpId: u.tpId, role: u.role === "admin" ? "Team leader" : rankName(u.rank), subtitle: u.role === "admin" ? `Team leader · ${team}` : rankName(u.rank) }}
          />
        </header>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
