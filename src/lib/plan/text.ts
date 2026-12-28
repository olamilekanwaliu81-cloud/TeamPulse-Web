// Reads a plan written freely (Google Docs, Word and so on): month tables, activity targets, habits, dated promises and
// question-and-answer pages. Pure: takes the lines of the file. Only what the person wrote is taken; nothing is invented.
import { levelOf, num, MONTH_NAMES, type Goals, type MonthTarget, type Written } from "./goals";

const monthIndex = (s: string) => MONTH_NAMES.findIndex((m) => m.toLowerCase() === s.trim().toLowerCase());
const BULLET = /^[●•▪◦\-*]\s*(\|\s*)?/;
const PAGE_NO = /^\d+\s*\/\s*\d+$/;

export function goalsFromLines(lines: string[]): Goals {
  const w: Written = { daily: [], weekly: [], monthly: [], team: [], channels: [], dated: [], leaders: [], quarterRows: [] };
  const months: MonthTarget[] = [];
  const g: Goals = {};
  const qa: { q: string; a: string[] }[] = [];

  type Block = "daily" | "weekly" | "team" | "activity" | "channels" | null;
  let block: Block = null;
  let leaderHeads: string[] = [];
  let paragraph = "";
  const paragraphs: string[] = [];
  const endParagraph = () => { if (paragraph) paragraphs.push(paragraph); paragraph = ""; };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || PAGE_NO.test(line)) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    const bullet = BULLET.test(line);
    const text = line.replace(BULLET, "").replace(/\s*\|\s*/g, " ").trim();

    // Numbered questions with their answers underneath.
    const q = line.match(/^\d\.\s*(.{8,})$/);
    if (q && /[a-z] /i.test(q[1]) && /^(how|which|what|why|am|when|did|who)\b/i.test(q[1])) { qa.push({ q: q[1], a: [] }); block = null; continue; }
    if (/^[A-H]\.\s+[A-Z]/.test(line)) { qa.push({ q: "", a: [] }); continue; }
    if (qa.length) {
      const last = qa[qa.length - 1];
      // A question that runs onto more lines, before any answer.
      if (!bullet && !last.a.length && last.q && !/\?\s*$/.test(last.q) && /^[a-z]|\?\s*$/.test(text)) last.q += ` ${text}`;
      else if (bullet && text) last.a.push(text);
      else if (text) {
        if (last.a.length && /^[a-z]/.test(text)) last.a[last.a.length - 1] += ` ${text}`;
        else last.a.push(text);
      }
    }

    // Tables with a month in the first cell.
    const m = cells.length > 1 ? monthIndex(cells[0]) : -1;
    if (m >= 0) {
      endParagraph();
      if (cells.length >= 6 && line.includes("₦") && leaderHeads.length) {
        const counts = leaderHeads.map((name, i) => ({ name, n: num(cells[i + 1]) ?? 0 }));
        w.leaders.push({ month: m + 1, counts, earnings: num(cells[leaderHeads.length + 1]) });
      } else if (cells.length >= 4 && !months[m]) {
        months[m] = { personal: num(cells[1]), team: num(cells[2]), qpv: num(cells[3]) };
      }
      continue;
    }
    const quarter = cells[0]?.match(/^quarter\s*([1-4])$/i);
    if (quarter && cells.length >= 3) { w.quarterRows.push({ quarter: Number(quarter[1]), personal: num(cells[1]), team: num(cells[2]) }); continue; }
    if (/^by the end/i.test(line) && cells.length >= 4) { leaderHeads = cells.slice(1).filter((c) => !/earning|neolife|monthly/i.test(c)); continue; }

    // Where one block ends and the next begins.
    if (/^channel\s*\|/i.test(line)) { block = "channels"; endParagraph(); continue; }
    if (/^activity\s*\|.*target/i.test(line)) { block = "activity"; endParagraph(); continue; }
    if (!bullet && cells.length === 1) {
      if (/^(every day|daily actions?)\b|^(monday|tuesday)\b.*(pm|am)/i.test(line)) { block = "daily"; endParagraph(); continue; }
      if (/^(every|each) week$|^weekly (actions?|activities)$/i.test(line)) { block = "weekly"; endParagraph(); continue; }
      if (/^team development$/i.test(line)) { block = "team"; endParagraph(); continue; }
      if (/^(prospecting|daily and weekly|weekly target|monthly activity|offices|leaders i|my \d{4}|leadership|quarterly)/i.test(line)) { block = null; endParagraph(); continue; }
    }

    if (block === "channels") {
      const when = cells.length >= 3 && /^(start|from|by|once|now|after|when|in |january|february|march|april|may|june|july|august|september|october|november|december)/i.test(cells[2]);
      const last = w.channels[w.channels.length - 1];
      if (when) w.channels.push({ name: cells[0], what: cells[1], when: cells[2] });
      else if (last && cells.length === 2) { last.what += ` ${cells[0]}`; last.when += ` ${cells[1]}`; }
      else if (last && /\b(near|secure|an|we|the)$/i.test(last.when)) last.when += ` ${cells.join(" ")}`;
      else if (last) last.what += ` ${cells.join(" ")}`;
      continue;
    }
    if (block === "activity") {
      if (cells.length >= 2 && /\d/.test(cells[1])) { w.monthly.push({ name: cells[0], target: cells[1] }); continue; }
      block = null;
    }
    if (bullet && (block === "daily" || block === "weekly" || block === "team")) { w[block].push(text); continue; }

    if (cells.length > 1 && !bullet) { endParagraph(); continue; }
    if (bullet) { endParagraph(); continue; }
    paragraph = paragraph ? `${paragraph} ${line}` : line;
    if (/[.!?]$/.test(line)) endParagraph();
  }
  endParagraph();

  // Sentences in the body: totals for the year, earnings, level now, and anything promised for a named month.
  const body = paragraphs.join(" ").replace(/\s+/g, " ");
  const all = lines.join(" ").replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ");
  const personal = body.match(/recruit\s+(\d+)\s*(?:-|–|to)?\s*(\d+)?\s+people personally/i);
  if (personal) w.statedPersonal = [Number(personal[1]), Number(personal[2] ?? personal[1])];
  const team = body.match(/team recruit\s+(\d+)/i);
  if (team) w.statedTeam = Number(team[1]);
  const goal = body.match(/goal of\s+₦\s*([\d.,]+\s*[kKmM]?)/i);
  if (goal) g.goalEarnings = num(goal[1]);
  const avg = all.match(/about\s+₦\s*([\d.,]+\s*[kKmM]?)\s*a month/i);
  if (avg) g.avgEarnings = num(avg[1]);
  const now = all.match(/\bas an?\s+((?:\d\s+)?(?:ruby|diamond|sapphire|emerald|executive|senior)?\s*(?:director|manager|distributor))/i);
  if (now) g.levelNow = levelOf(now[1]);

  for (const p of paragraphs) for (const s of p.split(/(?<=[.!?])\s+/)) {
    const named = s.match(new RegExp(`\\b(?:by|from|in)\\s+(?:\\d{1,2}\\s+)?(${MONTH_NAMES.join("|")})\\b`, "i"));
    if (named && /\bi (will|am going)\b/i.test(s) && !/^in \d{4}\b/i.test(s.trim())) w.dated.push({ month: monthIndex(named[1]) + 1, text: s.trim().slice(0, 240) });
  }
  const commit = lines.findIndex((l) => /commitment$/i.test(l.trim()) && l.trim().length < 40);
  if (commit >= 0) g.commitment = lines.slice(commit + 1).filter((l) => !PAGE_NO.test(l)).join(" ").slice(0, 600) || undefined;

  for (const { q, a } of qa) {
    if (!a.length) continue;
    const joined = a.join("; ").slice(0, 600);
    if (/earn monthly|business rank|rank do i want/i.test(q)) g.levelWant ??= levelOf(joined);
    else if (/held me back/i.test(q)) g.holdback = joined;
    else if (/why did i start/i.test(q)) g.why = joined;
    else if (/lessons/i.test(q)) g.startHabits = a.slice(0, 6);
    else if (/lose focus/i.test(q)) w.distractions = joined;
    else if (/activities/i.test(q)) w.weekly.push(...a);
    else if (/recruit and develop/i.test(q)) w.team.push(...a);
    else if (/standards/i.test(q)) g.goalTeam ??= num(joined.match(/(\d[\d,]*)\s*team member/i)?.[1]);
  }

  if (months.some(Boolean)) {
    g.months = Array.from({ length: 12 }, (_, i) => months[i] ?? {});
    g.goalQpv = months[11]?.qpv;
  }
  w.daily = w.daily.slice(0, 8);
  w.weekly = w.weekly.slice(0, 8);
  w.team = w.team.slice(0, 10);
  w.monthly = w.monthly.slice(0, 8);
  w.channels = w.channels.slice(0, 10).map((c) => ({ name: c.name.slice(0, 60), what: c.what.slice(0, 200), when: c.when.slice(0, 60) }));
  w.dated = w.dated.slice(0, 20);
  const found = w.daily.length + w.weekly.length + w.monthly.length + w.team.length + w.channels.length + w.dated.length + w.leaders.length;
  if (found) g.written = w;
  return Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) as Goals;
}
