// Reads the first sheet of an .xlsx file as rows of text. An .xlsx file is a zip of XML files.
import { inflateRawSync } from "node:zlib";

const MAX_XML = 20 * 1024 * 1024;

function unzip(file: Buffer, want: (name: string) => boolean): Map<string, string> {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("not a zip file");
  const out = new Map<string, string>();
  let at = file.readUInt32LE(end + 16);
  for (let i = file.readUInt16LE(end + 10); i > 0; i--) {
    if (file.readUInt32LE(at) !== 0x02014b50) throw new Error("damaged zip file");
    const method = file.readUInt16LE(at + 10), size = file.readUInt32LE(at + 20), nameLength = file.readUInt16LE(at + 28);
    const local = file.readUInt32LE(at + 42), name = file.toString("utf8", at + 46, at + 46 + nameLength);
    if (want(name)) {
      const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
      const data = file.subarray(start, start + size);
      out.set(name, (method === 8 ? inflateRawSync(data, { maxOutputLength: MAX_XML }) : data).toString("utf8"));
    }
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  return out;
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entities[e] ?? all);
const texts = (xml: string) => decode([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

export function sheetRows(file: Buffer): string[][] {
  const parts = unzip(file, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = [...(parts.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const sheet = parts.get("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("no sheet");
  return [...sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((row) => {
    const out: string[] = [];
    for (const [, attrs, body = ""] of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      // The cell's address (such as C7) says which column it is; empty cells are left out of the file.
      const ref = /\br="([A-Z]+)/.exec(attrs)?.[1];
      const col = ref ? [...ref].reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0) - 1 : out.length;
      if (col > 200) continue;
      const type = /\bt="(\w+)"/.exec(attrs)?.[1];
      const value = decode(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
      while (out.length < col) out.push("");
      out[col] = (type === "s" ? shared[Number(value)] ?? "" : type === "inlineStr" ? texts(body) : value).trim();
    }
    return out;
  });
}
