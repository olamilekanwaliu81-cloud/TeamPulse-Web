import { describe, expect, it } from "vitest";
import type { Answer } from "./answers";
import { buildRecord, detailsOf, paidSummary, parseRange, rangeStart } from "./record";
import { recordsPdf } from "./pdf";

const ans = (key: Answer["key"], month: string, answers: Record<string, unknown>, on = "2026-10-12"): Answer => ({ occ: `${key}@x`, key, month, answers, answeredAt: new Date(`${on}T10:00:00Z`) });
const TODAY = "2026-11-27", JOINED = "2026-08-20";

describe("buildRecord", () => {
  const answers = [
    ans("paid", "2026-10-01", { paid: false }),
    ans("paid", "2026-08-01", { paid: true }),
    ans("plan", "2026-10-01", { goals: [["I will", "call 10 people"], ["I must", "place my order"]], signups: 2, target: "$300 to $1,000", pp: 120, pq: 400 }),
  ];
  const rec = buildRecord(answers, { joined: JOINED, today: TODAY, from: rangeStart("all", TODAY, JOINED, answers) });
  const month = (m: string) => rec.find((r) => r.month === m)!;

  it("lists months newest first, from the month they joined", () => {
    expect(rec.map((r) => r.month)).toEqual(["2026-11-01", "2026-10-01", "2026-09-01", "2026-08-01"]);
  });
  it("tells paid, not paid, no answer and still open apart", () => {
    expect(month("2026-08-01").paid).toBe("paid");
    expect(month("2026-09-01").paid).toBe("none"); // closed without an answer
    expect(month("2026-10-01").paid).toBe("unpaid"); // answered "not yet"
    expect(month("2026-11-01").paid).toBe("open"); // the 28th question is open today
    expect(paidSummary(rec)).toEqual({ paid: 1, unpaid: 1, none: 1, due: 3 });
  });
  it("shows a closed question with no answer as missed, and leaves out what had not opened or closed before joining", () => {
    const sep = month("2026-09-01").items.map((i) => `${i.key}:${i.state}`);
    expect(sep).toContain("earn:missed");
    const aug = month("2026-08-01").items.map((i) => i.key);
    expect(aug).not.toContain("earn"); // closed on 13 Aug, before they joined
    expect(aug).toContain("paid");
    const nov = month("2026-11-01").items.map((i) => i.key);
    expect(nov).not.toContain("ppvdone"); // opens on the 28th, tomorrow
    expect(month("2026-11-01").items.find((i) => i.key === "signup")?.state).toBe("open"); // opened on 23 Nov
    expect(month("2026-11-01").items.find((i) => i.key === "plan")?.state).toBe("missed");
  });
  it("keeps every goal in full", () => {
    const plan = month("2026-10-01").items.find((i) => i.key === "plan")!;
    expect(plan.state).toBe("answered");
    expect(plan.lines[0]).toEqual({ label: "Goals for November", value: ["I will call 10 people", "I must place my order"] });
    expect(plan.lines.map((l) => l.label)).toContain("PPV planned for November");
  });
});

describe("details and ranges", () => {
  it("a December plan is for January", () => {
    const d = detailsOf(ans("plan", "2026-12-01", { goals: [["I will", "x"]], signups: 0, target: "$0 to $300" }));
    expect(d[0].label).toBe("Goals for January");
  });
  it("a confirmation says what was planned and what was confirmed", () => {
    expect(detailsOf(ans("ppvdone", "2026-11-01", { done: false, actual: 80, planned: 250 })).map((l) => l.value)).toEqual(["250", "80, not the 250 planned"]);
  });
  it("starts the range at the right month and never before they joined", () => {
    expect(rangeStart("3", TODAY, "2025-01-10")).toBe("2026-09-01");
    expect(rangeStart("12", TODAY, JOINED)).toBe("2026-08-01");
    expect(rangeStart("all", TODAY, JOINED)).toBe("2026-08-01");
    expect(parseRange("nonsense")).toBe("6");
    expect(parseRange("12")).toBe("12");
  });
});

describe("PDF", () => {
  const months = buildRecord([ans("plan", "2026-10-01", { goals: [["I will", "Olúwaṣeun ọmọ 🎉 " + "very long goal ".repeat(40)]], signups: 1, target: "$0 to $300" })], { joined: JOINED, today: TODAY, from: "2026-08-01" });
  it("makes a real PDF, even with accents, emoji and very long text", async () => {
    const bytes = await recordsPdf({ team: "Test team", heading: "Check-in record", generated: "2 Dec 2026", people: [{ name: "Ṣọlá Ọlátúndé", tpId: "06OW001", title: "Manager", months }] });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(2000);
  });
  it("makes a PDF even when there is nothing to show", async () => {
    const bytes = await recordsPdf({ team: "T", heading: "Check-in record", generated: "2 Dec 2026", people: [] });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
  });
});
