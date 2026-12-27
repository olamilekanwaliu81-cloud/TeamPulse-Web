import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { rankName } from "@/lib/rules";
import { ago } from "@/lib/format";
import { conversations } from "@/lib/messages";

export const metadata = { title: "Messages" };

export default async function Messages() {
  const u = await requireUser();
  if (u.role !== "admin") redirect(`/messages/${u.id}`);
  const [talks, all] = await Promise.all([conversations(u.teamId), teamMembers(u.teamId)]);
  const byId = new Map(all.map((m) => [m.id, m]));
  const started = new Set(talks.map((t) => t.memberId));
  const rest = all.filter((m) => m.role === "member" && m.status === "active" && !started.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="head"><div><h2>Messages</h2><p className="sub" style={{ margin: "2px 0 0" }}>Talk to a team member. They get an email telling them a message is waiting.</p></div></div>
      {talks.length > 0 && (
        <section className="card" style={{ marginTop: 12, maxWidth: 760 }}>
          <h3>Conversations</h3>
          <div className="rows">{talks.map((t) => (
            <div className="row" key={t.memberId}>
              <div className="grow"><div className="name">{byId.get(t.memberId)?.name ?? "Someone"} {t.unread > 0 && <span className="pill warn">{t.unread} new</span>}</div>
                <div className="sub">{t.lastFromMember ? "" : "You: "}{t.last.length > 70 ? `${t.last.slice(0, 70)}…` : t.last} · {ago(t.lastAt)}</div></div>
              <Link className="btn sm primary" href={`/messages/${t.memberId}`}>Open</Link>
            </div>))}</div>
        </section>
      )}
      <section className="card" style={{ marginTop: 16, maxWidth: 760 }}>
        <h3>Start a conversation</h3>
        {rest.length === 0 ? <div className="empty">{talks.length ? "Everyone who can sign in is listed above." : "No active members yet."}</div> : (
          <div className="rows">{rest.map((m) => (
            <div className="row" key={m.id}><div className="grow"><div className="name">{m.name}</div><div className="sub">{rankName(m.rank)}</div></div>
              <Link className="btn sm" href={`/messages/${m.id}`}>Message</Link></div>))}</div>
        )}
      </section>
    </>
  );
}
