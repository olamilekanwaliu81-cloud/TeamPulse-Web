import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { ago } from "@/lib/format";
import { MAX_MESSAGE, thread } from "@/lib/messages";
import { sendMessage } from "@/app/actions/messages";
import { ActionForm } from "@/components/ActionForm";
import { ThreadLive } from "@/components/ThreadLive";

export const metadata = { title: "Messages" };

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const all = await teamMembers(u.teamId);
  const admin = u.role === "admin";
  const member = all.find((m) => m.id === id && m.role === "member");
  if (!member || (!admin && id !== u.id)) notFound();
  const messages = await thread(u.teamId, id);
  const byId = new Map(all.map((m) => [m.id, m]));
  const unread = messages.filter((m) => m.senderId !== u.id && !m.readAt).length;
  return (
    <>
      <ThreadLive memberId={id} unread={unread} />
      <div className="head"><div><h2>{admin ? member.name : "Your team leader"}</h2><p className="sub" style={{ margin: "2px 0 0" }}>Only {admin ? "you and they" : "you and your team leader"} see this conversation.</p></div>
        {admin && <Link className="btn" href="/messages">All messages</Link>}</div>
      <section className="card" style={{ marginTop: 12, maxWidth: 760 }}>
        {messages.length === 0 && <div className="empty">No messages yet.</div>}
        {messages.map((m) => {
          const mine = m.senderId === u.id;
          return (
            <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", margin: "8px 0" }}>
              <div style={{ maxWidth: "85%", background: mine ? "var(--accent-soft)" : "var(--surface2)", borderRadius: 16, padding: "10px 14px" }}>
                <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.body}</div>
                <div className="sub" style={{ fontSize: ".75rem", marginTop: 4 }}>{mine ? "You" : byId.get(m.senderId)?.name ?? "Someone"} · {ago(m.createdAt)}{mine && m.readAt ? " · Read" : ""}</div>
              </div>
            </div>
          );
        })}
        {member.status === "active" ? (
          <ActionForm action={sendMessage} submit="Send">
            <input type="hidden" name="member" value={id} />
            <div className="field"><label htmlFor="msg">Your message</label><textarea id="msg" name="body" rows={3} maxLength={MAX_MESSAGE} /></div>
          </ActionForm>
        ) : <p className="notice bad">{member.name} cannot sign in yet, so you cannot message them here.</p>}
      </section>
    </>
  );
}
