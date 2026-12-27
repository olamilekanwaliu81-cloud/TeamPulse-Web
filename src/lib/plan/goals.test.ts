import { RANKS } from "../rules";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { afterUpload, analyze, levelOf, monthPlan, num, targetsDone } from "./goals";
import { goalsFromPdf } from "./read";

async function filled(file: string, values: Record<number, string>) {
  const doc = await PDFDocument.load(readFileSync(`assets/plan-2027/${file}`));
  for (const [i, v] of Object.entries(values)) doc.getForm().getTextField(`f${i}`).setText(v);
  return doc.save();
}

describe("2027 plan", () => {
  it("reads numbers and levels as people write them", () => {
    expect([num("₦30,000"), num("120k"), num("1 to 2"), num("none")]).toEqual([30000, 120000, 1, undefined]);
    expect([levelOf("Snr Manager"), levelOf("executive"), levelOf("Distributor"), levelOf("?")]).toEqual([2, 3, 0, undefined]);
  });

  it.each(["planner.pdf", "planner-print.pdf"])("reads the right boxes of %s", async (file) => {
    const g = await goalsFromPdf(await filled(file, {
      2: "Manager", 3: "Senior Manager", 8: "300", 13: "To pay my children's school fees", 23: "1,200",
      26: "1", 27: "2", 28: "400", 46: "3", 96: "5", 98: "1200", 132: "Call daily", 142: "Tunde", 147: "Ada",
      172: "Friends", 185: "3", 186: "4", 221: "Call 3 people",
    }));
    expect(g).toMatchObject({ levelNow: 1, levelWant: 2, avgQpv: 300, goalQpv: 1200, dailyProspects: 3, dailyFollowups: 4, firstAction: "Call 3 people", channels: 1, develop: ["Tunde", "Ada"] });
    expect(g.months![0]).toEqual({ personal: 1, team: 2, qpv: 400 });
    expect(g.months![3].personal).toBe(3); // April, after the quarter total row
    expect(g.months![11]).toMatchObject({ personal: 5, qpv: 1200 });
    expect(g.quarters![0]).toBe("Call daily");
  });

  it("gives nothing for a file it cannot read", async () => {
    expect(await goalsFromPdf(new Uint8Array([1, 2, 3]))).toEqual({});
  });

  it("points out what is missing and what is too low", () => {
    const a = analyze({ levelWant: 2, goalQpv: 600, dailyProspects: 1 }, "Ada Bello", 1);
    expect(a.work.join(" ")).toContain("below the 1,000");
    expect(a.work.join(" ")).toContain("Your level suggests 60");
    expect(a.encouragement).toContain("Ada");
  });

  it("shares the yearly totals across the months", () => {
    const g = { yearReal: 1_200_000, yearOnline: 600_000 };
    expect(monthPlan(g, 0, 1).tasks.join(" ")).toContain("₦100,000 from your real-life business and $50,000 online");
    expect(analyze(g, "Ada", 0).strengths.join(" ")).toContain("₦1,200,000 from your real-life business and $600,000 online");
    expect(analyze(g, "Ada", 0).work.join(" ")).not.toContain("monthly earnings");
    expect(monthPlan({}, 0, 12).qpv).toBe(500); // no QPV written: the next level's number
  });

  it("reads the other answers the review uses", async () => {
    const g = await goalsFromPdf(await filled("planner.pdf", {
      9: "4", 10: "7", 14: "A disciplined leader", 15: "Sleeping late", 16: "Daily calls", 25: "3 Managers",
      111: "20,000", 129: "90,000", 184: "7pm", 217: "A car",
    }));
    expect(g).toMatchObject({ recruitsLastYear: 4, teamRecruitsLastYear: 7, become: "A disciplined leader", stopHabits: ["Sleeping late"], startHabits: ["Daily calls"], leadersGoal: "3 Managers", dailyTime: "7pm", bigExpense: "A car", quarterEarnings: [20000, null, null, 90000] });
    expect(monthPlan(g, 0, 2).tasks.join(" ")).toContain("₦20,000 a month by the end of March");
  });

  it("drops the old file's answers on a new upload and keeps saved targets", () => {
    const old = { why: "old reason from the first file", goalQpv: 900, levelWant: 3, yearOnline: 500, targetsSaved: true };
    const next = afterUpload(old, { levelWant: 4, dailyProspects: 3 });
    expect(next).toMatchObject({ levelWant: 3, pdfLevelWant: 4, yearOnline: 500, dailyProspects: 3, fileRead: true });
    expect(next.why).toBeUndefined();
    expect(next.goalQpv).toBeUndefined();
    expect(analyze(next, "Ada", 0).work.join(" ")).toContain("Your file says Director and section 3 says Executive Manager");
  });

  it("does not call boxes empty when the file could not be read", () => {
    const g = afterUpload({ levelWant: 2, goalTeam: 20, targetsSaved: true }, {});
    const work = analyze(g, "Ada", 0).work.join(" ");
    expect(work).toContain("could not read");
    expect(work).not.toMatch(/reason for building|Follow-up|Duplication|monthly QPV/);
    expect(targetsDone(g)).toBe(true);
    expect(targetsDone(afterUpload({}, { levelWant: 2 }))).toBe(false); // section 3 still to be saved
  });

  it("checks the monthly boxes against the team goal", () => {
    const months = Array.from({ length: 12 }, () => ({ personal: 1 }));
    expect(analyze({ months, goalTeam: 50 }, "Ada", 0).work.join(" ")).toContain("add up to 12 new people");
  });

  it("plans twelve months that climb to the December goal", () => {
    const g = { avgQpv: 200, goalQpv: 1000, recruitsPerMonth: 2 };
    const qpv = Array.from({ length: 12 }, (_, i) => monthPlan(g, 1, i + 1).qpv!);
    expect(qpv[11]).toBe(1000);
    expect([...qpv].sort((a, b) => a - b)).toEqual(qpv);
    expect(monthPlan(g, 1, 1).tasks.join(" ")).toMatch(/100 PPV[\s\S]*Recruit[\s\S]*Follow up[\s\S]*downline[\s\S]*Duplicate[\s\S]*money/);
  });
});

describe("titles above Director", () => {
  it("reads every title name back as itself", () => {
    RANKS.forEach((r, i) => expect(levelOf(r.name)).toBe(i));
    expect(levelOf("Ruby 3")).toBe(9);
    expect(levelOf("5 star diamond director")).toBe(16);
    expect(levelOf("sapphire by 2027")).toBe(6);
  });
  it("says what a higher title asks, in the advice and the month", () => {
    const g = { levelNow: 4, levelWant: 7 };
    expect(analyze(g, "Ada", 4).work.join(" ")).toContain("3 Director legs and 20,000 group PV");
    expect(monthPlan(g, 4, 1).tasks.join(" ")).toContain("Build towards 1 Ruby Director");
  });
});
