import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { linesFromPdf } from "./lines";
import { LETTER_MARK, NOTES_MARK, expertPrompt, letterHtml, readAnswer, withoutDetails } from "./prompt";
import { kindOf } from "../mail-kinds";

const leader = { name: "Ada Obi", rank: 5 };
const brief = { name: "Ridwan Joy Bello", rankNow: 3, rankWant: 4, notes: "Ridwan follows up late", goalText: "Name: RIDWAN BELLO\nReach 4,000 QPV" };
const body = "Dear [NAME],\n\nI read your goal and I like how clear it is about what you want this year.\n\n**What to do first (urgent)**\n\n* Speak to 5 people a day by 15 January.\n- Hold one training each week.\n\nYour first 7 days\nCall your list, [NAME].";
const answer = `Here you go!\n\n**${NOTES_MARK}**\n\nMy opinion: 7 out of 10 for [NAME].\n\n---\n\n## ${LETTER_MARK}\n\n${body}`;

describe("the expert prompt", () => {
  it("carries the goal and the NeoLife facts, and not the person's name", () => {
    const p = expertPrompt(brief, "1 January 2027");
    expect(p).toContain("Reach 4,000 QPV");
    expect(p).toContain("Today is 1 January 2027");
    expect(p).toContain("- Director: 4,000 QPV in a month");
    expect(p).toContain("[NAME] follows up late");
    expect(p).not.toMatch(/ridwan|bello/i);
  });
  it("asks for the attached file when nothing could be read", () => {
    expect(expertPrompt({ ...brief, goalText: "" }, "1 January 2027")).toContain("in the file I have attached");
  });
  it("removes contact details and keeps money, dates and ordinary words", () => {
    const t = withoutDetails("Call 0803 123 4567 or +2348031234567, a@b.com, 234-1234567. Joy Bello finds joy in ₦1,200,000 by 15/01/2027.", "Ridwan Joy Bello");
    expect(t).toBe("Call [PHONE] or [PHONE], [EMAIL], [ID]. [NAME] finds joy in ₦1,200,000 by 15/01/2027.");
  });
});

describe("the pasted answer", () => {
  it("splits the private notes from the letter, fills in the name and signs it", () => {
    const r = readAnswer(answer, "Mr Ridwan", leader)!;
    expect(r.analysis).toBe("My opinion: 7 out of 10 for Mr Ridwan.");
    expect(r.letter.startsWith("Dear Mr Ridwan,")).toBe(true);
    expect(r.letter).not.toMatch(/\*|\[NAME\]|7 out of 10/);
    expect(r.letter.endsWith("Ada Obi\nEmerald Director")).toBe(true);
  });
  it("refuses an answer whose letter cannot be told from the private notes", () => {
    expect(readAnswer(body, "Mr Ridwan", leader)).toBeNull();
    expect(readAnswer(`${NOTES_MARK}\nPrivate only`, "Mr Ridwan", leader)).toBeNull();
  });
  it("refuses the prompt itself pasted back", () => {
    expect(readAnswer(expertPrompt(brief, "1 January 2027"), "Mr Ridwan", leader)).toBeNull();
  });
  it("becomes an email with headings and lists, and escapes what was typed", () => {
    const html = letterHtml(readAnswer(answer, "<b>", leader)!.letter);
    expect(html).toContain("<b>What to do first (urgent)</b>");
    expect(html).toContain("<b>Your first 7 days</b>");
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain("Dear &lt;b&gt;,");
    expect(html).toContain("Ada Obi<br>Emerald Director");
    expect(kindOf("Your 2027 goal: advice from Ada Obi")).toBe("Yearly plan");
  });
});

it("reads planner boxes beside their labels and shows what was left blank", async () => {
  const doc = await PDFDocument.load(readFileSync("assets/plan-2027/planner.pdf"));
  for (const [i, v] of [[3, "Director"], [26, "1"], [28, "400"]] as const) doc.getForm().getTextField(`f${i}`).setText(v);
  const lines = await linesFromPdf(await doc.save(), { boxes: true });
  expect(lines).toContain("Level I want by December 2027: | Director");
  expect(lines).toContain("January | 1 | (blank) | 400 | (blank) | (blank)");
});

describe("a senior leader", () => {
  it("is asked for an update, not to come and meet", () => {
    const rule = /Do not ask them to come and meet me/;
    expect(expertPrompt(brief, "2 January 2027")).not.toMatch(rule);
    expect(expertPrompt({ ...brief, rankNow: 7 }, "2 January 2027")).toMatch(rule);
  });
});
