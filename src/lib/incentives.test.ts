import { describe, expect, it } from "vitest";
import { incentiveEmail, offerOpen, offersFor, sentKind } from "./incentives";
import { kindOf } from "./mail-kinds";
import { RANKS, rankName } from "./rules";

describe("incentives", () => {
  it("offers each title only its own next step", () => {
    const rewards = RANKS.map((_, r) => offersFor(r)[0].reward);
    expect(rewards.slice(0, 7)).toEqual(["₦11,000", "₦22,000", "₦44,000", "₦68,000", "₦68,000", "₦400,000", "₦700,000"]);
    expect(rewards[15]).toBe("₦18,000,000");
    for (let r = 0; r < RANKS.length - 1; r++) {
      const titles = offersFor(r).map((o) => o.title).filter((t) => t.startsWith("Step up"));
      expect(titles).toEqual([`Step up to ${rankName(r + 1)}`]);
    }
  });
  it("keeps monthly rewards for the titles that hold them", () => {
    const monthly = (r: number) => offersFor(r).find((o) => o.reward.endsWith("a month"))?.reward;
    expect([0, 4, 5, 6, 7, 9, 10, 16].map(monthly)).toEqual([undefined, undefined, "₦100,000 a month", "₦100,000 a month", "₦120,000 a month", "₦120,000 a month", "₦150,000 a month", "₦150,000 a month"]);
  });
  it("never shows a Distributor anything meant for a higher title", () => {
    const { html } = incentiveEmail(0);
    expect(html).not.toMatch(/Director|Senior Manager|Executive|₦22,000|₦68,000/);
    expect(html).toContain("18 PV");
  });
  it("lists every incentive in the book, against the right titles", () => {
    const titles = (r: number) => offersFor(r).map((o) => o.title).join("|");
    expect(titles(6)).toContain("Presidential Pursuit");
    expect(titles(11)).toContain("Silverado");
    expect(titles(9)).not.toContain("President's Team consistency cash");
    expect(offersFor(10).find((o) => o.title.includes("consistency cash"))?.reward).toBe("₦1,200,000 or ₦2,400,000");
    expect(offersFor(16).find((o) => o.title.includes("development bonus"))?.reward).toBe("up to ₦40,320,000");
    expect(titles(12)).toContain("Top Up");
    expect(titles(13)).not.toContain("Profit Sharing");
    expect(titles(14)).toContain("Profit Sharing");
  });
  it("never emails a trip that has already happened", () => {
    for (const r of [6, 10, 16]) expect(incentiveEmail(r).html).not.toMatch(/Egypt|Amsterdam|Pursuit/);
  });
  it("has an email for every title, and lets updated figures be sent again", () => {
    RANKS.forEach((_, r) => expect(incentiveEmail(r).subject).toMatch(/^NeoLife incentive: .+ for you$/));
    expect([sentKind(5, 0), sentKind(5, 1)]).toEqual(["incentive-5", "incentive-5-u1"]);
  });
  it("is filed under incentives and closes when the book ends", () => {
    expect(kindOf(incentiveEmail(2).subject)).toBe("Incentives");
    expect([offerOpen("2026-12-31"), offerOpen("2027-01-01")]).toEqual([true, false]);
  });
});
