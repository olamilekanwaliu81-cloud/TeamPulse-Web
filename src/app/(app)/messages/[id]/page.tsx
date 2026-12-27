import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { teamMembers } from "@/lib/users";
import { rankName } from "@/lib/rules";
import { MAX_MESSAGE, thread } from "@/lib/messages";
import { clockTime, dayLabel } from "@/lib/chat-time";
import { Avatar } from "@/components/Avatar";
import { ChatList } from "@/components/ChatList";
import { ChatScroll } from "@/components/ChatScroll";
import { ChatComposer } from "@/components/ChatComposer";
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
  const unread = messages.filter((m) => m.senderId !== u.id && !m.readAt).length;
  const other = admin ? member : all.find((m) => m.role === "admin") ?? member;
  const byId = new Map(all.map((m) => [m.id, m]));
  const quick = admin ? ["Did you sign someone up?", "Please send me the details.", "Well done, keep going! 🎉"] : ["Yes, I did.", "I will send the details today.", "Thank you! 🙏"];
  return (
    <div className={`chat thread ${admin ? "" : "solo"}`}>
      <ThreadLive memberId={id} unread={unread} />
      {admin && <ChatList teamId={u.teamId} current={id} />}
      <section className="chat-pane">
        <header className="chat-head">
          <Link className="chat-back" href={admin ? "/messages" : "/home"} aria-label={admin ? "All messages" : "Home"}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </Link>
          <Avatar user={other} />
          <div className="chat-who"><h2>{other.name}</h2><p>{admin ? rankName(member.rank) : "Your team leader"} · Private conversation</p></div>
          {admin && <Link className="chat-profile" href={`/team/${member.id}`}>Profile</Link>}
        </header>

        <ChatScroll count={messages.length}>
          {messages.length === 0 && (
            <div className="chat-empty"><span aria-hidden="true">👋</span><b>Say hello</b><p>Only {admin ? `you and ${member.name}` : "you and your team leader"} see what is written here.</p></div>
          )}
          {messages.map((m, i) => {
            const mine = m.senderId === u.id;
            const prev = messages[i - 1], next = messages[i + 1];
            const day = dayLabel(m.createdAt);
            const newDay = !prev || dayLabel(prev.createdAt) !== day;
            // Messages from one person within five minutes read as one group.
            const joins = (a: typeof m, b: typeof m) => a.senderId === b.senderId && Math.abs(b.createdAt.getTime() - a.createdAt.getTime()) < 300_000 && dayLabel(a.createdAt) === dayLabel(b.createdAt);
            const first = !prev || !joins(prev, m), end = !next || !joins(m, next);
            const sender = byId.get(m.senderId);
            return (
              <div key={m.id} className="chat-item">
                {newDay && <div className="chat-day"><span>{day}</span></div>}
                <div className={`chat-line ${mine ? "mine" : "theirs"} ${first ? "first" : ""} ${end ? "end" : ""}`}>
                  {!mine && <span className="chat-face">{end && sender && <Avatar user={sender} />}</span>}
                  <div className="chat-bubble">
                    <span className="chat-text">{m.body}</span>
                    <span className="chat-meta">
                      <time>{clockTime(m.createdAt)}</time>
                      {mine && <span className={`chat-ticks ${m.readAt ? "read" : ""}`} aria-label={m.readAt ? "Read" : "Sent"} title={m.readAt ? "Read" : "Sent"}>{m.readAt ? "✓✓" : "✓"}</span>}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </ChatScroll>

        {member.status === "active"
          ? <ChatComposer memberId={id} max={MAX_MESSAGE} quick={quick} />
          : <p className="notice bad chat-off">{member.name} cannot sign in yet, so you cannot message them here.</p>}
      </section>
    </div>
  );
}
