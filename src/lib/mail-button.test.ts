import { describe, expect, it } from "vitest";
import { wrap, type Mail } from "./mail";

const mail = (ctaUrl: string): Mail => ({ to: "a@b.test", name: "Ada", subject: "s", html: "<p>Hi</p>", ctaLabel: "Open", ctaUrl });
const button = (html: string) => html.match(/<a href="([^"]*)"/)?.[1];
const id = "00000000-0000-0000-0000-000000000000";

describe("email button", () => {
  it("opens account links directly, the same address as written under it", () => {
    for (const url of ["https://x.test/set-password/abc", "https://x.test/verify/abc"]) {
      expect(button(wrap(mail(url), id))).toBe(url);
    }
  });
  it("still counts clicks on other emails", () => {
    expect(button(wrap(mail("https://x.test/checkins?key=plan"), id))).toContain(`/t/c/${id}`);
  });
});
