import { describe, expect, it } from "vitest";
import { clockTime, dayLabel, listTime } from "./chat-time";

describe("chat times", () => {
  const now = new Date("2026-12-27T00:30:00Z"); // 01:30 in Lagos
  it("uses the team's day, not the server's", () => {
    expect(dayLabel(new Date("2026-12-26T23:15:00Z"), now)).toBe("Today");
    expect(dayLabel(new Date("2026-12-26T22:00:00Z"), now)).toBe("Yesterday");
    expect(clockTime(new Date("2026-12-26T23:15:00Z"))).toBe("00:15");
    expect(listTime(new Date("2026-12-20T12:00:00Z"), now)).toBe("20 Dec");
  });
});
