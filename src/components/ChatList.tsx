import Link from "next/link";
import { teamMembers } from "@/lib/users";
import { rankName } from "@/lib/rules";
import { conversations } from "@/lib/messages";
import { listTime } from "@/lib/chat-time";
import { Avatar } from "./Avatar";

/** The leader's inbox: conversations first, then everyone else who can be messaged. */
export async function ChatList({ teamId, current }: { teamId: string; current?: string }) {
  const [talks, all] = await Promise.all([conversations(teamId), teamMembers(teamId)]);
  const byId = new Map(all.map((m) => [m.id, m]));
  const started = new Set(talks.map((t) => t.memberId));
  const rest = all.filter((m) => m.role === "member" && m.status === "active" && !started.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
  const unread = talks.reduce((n, t) => n + t.unread, 0);
  return (
    <aside className="chat-list" aria-label="Conversations">
      <div className="chat-list-head"><h2>Messages</h2>{unread > 0 && <span className="chat-count">{unread} new</span>}</div>
      <div className="chat-list-body">
        {talks.map((t) => {
          const m = byId.get(t.memberId);
          if (!m) return null;
          return (
            <Link key={m.id} href={`/messages/${m.id}`} className={`chat-row ${t.unread ? "unread" : ""}`} aria-current={current === m.id ? "page" : undefined}>
              <Avatar user={m} />
              <span className="chat-row-main">
                <span className="chat-row-top"><b>{m.name}</b><time>{listTime(t.lastAt)}</time></span>
                <span className="chat-row-bottom"><span>{t.lastFromMember ? "" : "You: "}{t.last}</span>{t.unread > 0 && <i>{t.unread}</i>}</span>
              </span>
            </Link>
          );
        })}
        {rest.length > 0 && <p className="chat-label">Start a conversation</p>}
        {rest.map((m) => (
          <Link key={m.id} href={`/messages/${m.id}`} className="chat-row" aria-current={current === m.id ? "page" : undefined}>
            <Avatar user={m} />
            <span className="chat-row-main"><span className="chat-row-top"><b>{m.name}</b></span><span className="chat-row-bottom"><span>{rankName(m.rank)}</span></span></span>
          </Link>
        ))}
        {!talks.length && !rest.length && <p className="chat-label">No active members yet.</p>}
      </div>
    </aside>
  );
}
