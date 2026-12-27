// Messages between a team leader and a member. A conversation belongs to the member; the leader is the other side.
import { cache } from "react";
import { db } from "./db";

export const MAX_MESSAGE = 2000;

export type Message = { id: string; memberId: string; senderId: string; body: string; readAt: Date | null; createdAt: Date };
type Row = { id: string; member_id: string; sender_id: string; body: string; read_at: Date | null; created_at: Date };
const toMessage = (r: Row): Message => ({ id: r.id, memberId: r.member_id, senderId: r.sender_id, body: r.body, readAt: r.read_at, createdAt: r.created_at });

/** The newest 200 messages of one conversation, oldest first. */
export async function thread(teamId: string, memberId: string): Promise<Message[]> {
  const rows = await db()<Row[]>`select id, member_id, sender_id, body, read_at, created_at from messages
    where team_id = ${teamId} and member_id = ${memberId} order by created_at desc limit 200`;
  return rows.map(toMessage).reverse();
}

export type Summary = { memberId: string; last: string; lastAt: Date; lastFromMember: boolean; unread: number };

/** For the leader: every conversation, the newest first, with how many of the member's messages are unread. */
export const conversations = cache(async (teamId: string): Promise<Summary[]> => {
  const rows = await db()<{ member_id: string; body: string; created_at: Date; from_member: boolean; unread: number }[]>`
    select distinct on (member_id) member_id, body, created_at, sender_id = member_id as from_member,
      (count(*) filter (where sender_id = member_id and read_at is null) over (partition by member_id))::int as unread
    from messages where team_id = ${teamId} order by member_id, created_at desc`;
  return rows.map((r) => ({ memberId: r.member_id, last: r.body, lastAt: r.created_at, lastFromMember: r.from_member, unread: r.unread }))
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
});

/** For a member: how many messages from the leader they have not opened. */
export const unreadForMember = cache(async (userId: string): Promise<number> => {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from messages where member_id = ${userId} and sender_id <> ${userId} and read_at is null`;
  return r?.n ?? 0;
});
