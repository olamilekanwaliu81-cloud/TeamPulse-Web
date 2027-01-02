import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { figuresFor, figuresText, ownGroup } from "./report";
import { sheetRows } from "./xlsx";

/** A small .xlsx: a zip with one sheet, numbers as numbers and text as inline text. */
function xlsx(rows: (string | number)[][]): Buffer {
  const xml = `<worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => {
    const ref = `${String.fromCharCode(65 + c)}${i + 1}`;
    return v === "" ? "" : typeof v === "number" ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`;
  }).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const name = Buffer.from("xl/worksheets/sheet1.xml"), data = deflateRawSync(Buffer.from(xml));
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, end]);
}

const HEAD = ["Lvl", "First Name", "Last Name", "Upline QDR ID", "Title", "Status", "PV", "QPV", "GPV", "Legs", "ID"];
const id = (x: number) => `063-${String(9000000 + x)}`;
// [level, first name, upline, title, PV, QPV, GPV, ID]
const team: [number | string, string, number, string, number, number, number, number][] = [
  ["", "Top", 0, "DIR", 142, 1141, 14778, 1],
  [2, "Ruby", 1, "1RD", 136, 5613, 13637, 2],
  [3, "Quiet", 2, "EM", 0, 276, 276, 3],
  [5, "Under", 2, "M", 276, 276, 276, 4],
  [3, "Sapphire", 2, "SD", 136, 4019, 8024, 5],
  [4, "Strong", 5, "QDR", 354, 4005, 4005, 6],
  [4, "Skipped", 2, "DST", 288, 288, 288, 7],
  [3, "Senior", 2, "SM", 288, 872, 872, 8],
  [3, "Small", 2, "DST", 276, 276, 276, 9],
  [3, "Nearly", 2, "DIR", 136, 3491, 3491, 10],
  [3, "Resting", 2, "DIR", 0, 274, 274, 11],
  [2, "Next", 1, "SM", 24, 278, 278, 12],
];
const file = () => xlsx([HEAD, ...team.map(([lvl, first, up, title, pv, qpv, gpv, n]) => [lvl, first, "Person", up ? id(up) : "", title, title, pv, qpv, gpv, "", id(n)])]);

describe("the sales report", () => {
  it("finds the person and their direct legs, past levels with no sales", () => {
    const f = figuresFor(sheetRows(file()), "Mr Ruby Person", "December 2026");
    expect(f.me).toMatchObject({ title: "1RD", qpv: 5613, gpv: 13637 });
    expect(f.legs.map((l) => l.name.split(" ")[0])).toEqual(["Quiet", "Sapphire", "Skipped", "Senior", "Small", "Nearly", "Resting"]);
    // The legs that did not reach 4,000, plus their own PV, are the whole of their QPV.
    expect(f.legs.filter((l) => l.qpv < 4000).reduce((s, l) => s + l.qpv, f.me.pv)).toBe(f.me.qpv);
    expect(ownGroup(f)).toBe(1848);
  });
  it("finds them by NeoLife ID, and says when the name is not there or is not enough", () => {
    expect(figuresFor(sheetRows(file()), id(5), "December 2026").me.gpv).toBe(8024);
    expect(() => figuresFor(sheetRows(file()), "Nobody", "December 2026")).toThrow(/not in that report/);
    expect(() => figuresFor(sheetRows(file()), "Person", "December 2026")).toThrow(/More than one/);
    expect(() => figuresFor(sheetRows(xlsx([["Something", "else"]])), "Ruby", "December 2026")).toThrow(/not the Sales Performance Report/);
  });
  it("writes the figures for the prompt without names or IDs", () => {
    const text = figuresText(figuresFor(sheetRows(file()), "Ruby Person", "December 2026"));
    expect(text).toContain("DECEMBER 2026");
    expect(text).toContain("509 short of 4,000");
    expect(text).toContain("without the Director-titled legs: 1,848");
    expect(text).not.toMatch(/Person |Sapphire Person|063-|Nearly|Resting/);
  });
});
