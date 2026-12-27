import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ChatList } from "@/components/ChatList";

export const metadata = { title: "Messages" };

export default async function Messages() {
  const u = await requireUser();
  if (u.role !== "admin") redirect(`/messages/${u.id}`);
  return (
    <div className="chat inbox">
      <ChatList teamId={u.teamId} />
      <section className="chat-welcome">
        <span className="chat-welcome-ic" aria-hidden="true">💬</span>
        <h3>Your team, one tap away</h3>
        <p>Pick someone to start talking. They get an email saying a message is waiting, and you get one when they reply.</p>
      </section>
    </div>
  );
}
