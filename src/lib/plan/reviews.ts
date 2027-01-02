// The goals a leader added by hand, and the advice letters written for them. Every query is limited to the leader's own team.
import { db } from "../db";
import type { Figures } from "./report";

export type GoalReview = {
  id: string; userId: string | null; name: string; greeting: string; email: string | null; rankNow: number; rankWant: number | null;
  notes: string | null; goalText: string; analysis: string | null; letter: string | null; answeredAt: Date | null; sentAt: Date | null; createdAt: Date; figures: Figures | null;
};
type Row = {
  id: string; user_id: string | null; name: string; greeting: string; email: string | null; rank_now: number; rank_want: number | null;
  notes: string | null; goal_text: string; analysis: string | null; letter: string | null; answered_at: Date | null; sent_at: Date | null; created_at: Date; figures: string | null;
};
const toReview = (r: Row): GoalReview => ({
  id: r.id, userId: r.user_id, name: r.name, greeting: r.greeting, email: r.email, rankNow: r.rank_now, rankWant: r.rank_want,
  notes: r.notes, goalText: r.goal_text, analysis: r.analysis, letter: r.letter, answeredAt: r.answered_at, sentAt: r.sent_at, createdAt: r.created_at,
  figures: r.figures ? (JSON.parse(r.figures) as Figures) : null,
});
const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export async function reviewsOf(teamId: string): Promise<GoalReview[]> {
  return (await db()<Row[]>`select * from goal_reviews where team_id = ${teamId} order by created_at desc limit 200`).map(toReview);
}
export async function reviewById(teamId: string, id: string): Promise<GoalReview | null> {
  if (!isId(id)) return null;
  const rows = await db()<Row[]>`select * from goal_reviews where id = ${id} and team_id = ${teamId}`;
  return rows[0] ? toReview(rows[0]) : null;
}
export async function addReview(teamId: string, r: Omit<GoalReview, "id" | "analysis" | "letter" | "answeredAt" | "sentAt" | "createdAt" | "figures">): Promise<string> {
  const rows = await db()<{ id: string }[]>`
    insert into goal_reviews (team_id, user_id, name, greeting, email, rank_now, rank_want, notes, goal_text)
    values (${teamId}, ${r.userId}, ${r.name}, ${r.greeting}, ${r.email}, ${r.rankNow}, ${r.rankWant}, ${r.notes}, ${r.goalText}) returning id`;
  return rows[0].id;
}
export async function saveFigures(teamId: string, id: string, figures: Figures) {
  await db()`update goal_reviews set figures = ${JSON.stringify(figures)} where id = ${id} and team_id = ${teamId}`;
}
/** A new answer starts a new letter, which has not been sent. */
export async function saveAnswer(teamId: string, id: string, analysis: string, letter: string) {
  await db()`update goal_reviews set analysis = ${analysis}, letter = ${letter}, answered_at = now(), sent_at = null where id = ${id} and team_id = ${teamId}`;
}
export async function saveLetter(teamId: string, id: string, letter: string) {
  await db()`update goal_reviews set letter = ${letter} where id = ${id} and team_id = ${teamId}`;
}
export async function markLetterSent(teamId: string, id: string) {
  await db()`update goal_reviews set sent_at = now() where id = ${id} and team_id = ${teamId}`;
}
export async function removeReview(teamId: string, id: string) {
  await db()`delete from goal_reviews where id = ${id} and team_id = ${teamId}`;
}
