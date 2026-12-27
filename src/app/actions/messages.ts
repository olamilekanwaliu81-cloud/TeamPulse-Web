"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { teamMembers, userById, type User } from "@/lib/users";
import { appUrl, sendMail } from "@/lib/mail";
import { esc } from "@/lib/emails";
import { firstName } from "@/lib/rules";
import { MAX_MESSAGE } from "@/lib/messages";
import type { FormState } from "./auth";

/** The member whose conversation this person may read and write: their own, or for the leader anyone in the team. */
async function threadMember(viewer: User, id: string): Promise<User | null> {
  if (viewer.role !== "admin") return id === viewer.id ? viewer : null;
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const m = await userById(id);
  return m && m.teamId === viewer.teamId && m.role === "member" ? m : null;
}

/** The email says a message is waiting. It never carries the message itself. */
async function notify(sender: User, member: User) {
  const fromLeader = sender.role === "admin";
  const to = fromLeader ? [member] : (await teamMembers(sender.teamId)).filter((x) => x.role === "admin" && x.status === "active");
  for (const r of to)
    await sendMail({
      to: r.email, name: r.name, teamId: sender.teamId,
      subject: fromLeader ? "Your team leader sent you a message" : `${sender.name} sent you a message`,
      html: `<p>Hi ${esc(firstName(r.name))}, ${fromLeader ? `your team leader, ${esc(sender.name)},` : esc(sender.name)} sent you a message on TeamPulse. Open it to read and reply.</p>`,
      ctaLabel: "Read the message", ctaUrl: `${appUrl()}/messages/${member.id}`,
    });
}

export async function sendMessage(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireUser();
  const member = await threadMember(u, String(f.get("member") ?? ""));
  if (!member) return { error: "That conversation was not found." };
  if (member.status !== "active") return { error: `${firstName(member.name)} cannot sign in yet, so they would not see it.` };
  const body = String(f.get("body") ?? "").trim();
  if (!body) return { error: "Write your message first." };
  if (body.length > MAX_MESSAGE) return { error: `Keep it under ${MAX_MESSAGE.toLocaleString("en-US")} characters.` };
  // One email per batch: if the other side has not opened an earlier message from this side, they were already told.
  const [waiting] = await db()`select 1 from messages where member_id = ${member.id} and read_at is null
    and (sender_id = member_id) = ${u.id === member.id} limit 1`;
  await db()`insert into messages (team_id, member_id, sender_id, body) values (${u.teamId}, ${member.id}, ${u.id}, ${body})`;
  if (!waiting) after(() => notify(u, member));
  revalidatePath("/", "layout");
  return { ok: "Sent." };
}

/** Called when a conversation is on screen: the other side's messages are now read. */
export async function markRead(memberId: string) {
  const u = await requireUser();
  const member = await threadMember(u, memberId);
  if (!member) return;
  const done = await db()`update messages set read_at = now() where member_id = ${member.id} and read_at is null
    and (sender_id = member_id) = ${u.role === "admin"} returning id`;
  if (done.length) revalidatePath("/", "layout");
}
