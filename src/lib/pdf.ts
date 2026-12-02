// Makes the PDF of a record. Only the standard PDF fonts are used, so nothing has to be loaded from disk.
// Those fonts cannot draw every letter, so accents are removed (ọ becomes o) and anything else becomes "?".

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { PAID_TEXT, paidSummary, periodText, type MonthRecord } from "./record";

export type PdfPerson = { name: string; tpId: string; neoId?: string; title: string; months: MonthRecord[] };
export type PdfInput = { team: string; heading: string; generated: string; people: PdfPerson[] };

const A4 = { w: 595.28, h: 841.89 }, M = 50, INK = rgb(0.06, 0.11, 0.27), MUTED = rgb(0.42, 0.47, 0.6), BLUE = rgb(0.18, 0.38, 0.96), LINE = rgb(0.88, 0.9, 0.95);
const GOOD = rgb(0.09, 0.54, 0.32), BAD = rgb(0.84, 0.23, 0.23), WARN = rgb(0.7, 0.42, 0);

/** Plain text a standard PDF font can draw. */
export function pdfSafe(text: string, font: PDFFont): string {
  const ok = font.getCharacterSet();
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
    .split("").map((c) => (ok.includes(c.codePointAt(0)!) ? c : "?")).join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of pdfSafe(text, font).split(" ")) {
    // A word longer than the line (a web address, say) is cut where it no longer fits.
    let w = word;
    while (font.widthOfTextAtSize(w, size) > width) {
      let n = w.length - 1;
      while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > width) n--;
      if (line) { out.push(line); line = ""; }
      out.push(w.slice(0, n));
      w = w.slice(n);
    }
    const next = line ? `${line} ${w}` : w;
    if (line && font.widthOfTextAtSize(next, size) > width) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

export async function recordsPdf(input: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(pdfSafe(input.heading, reg)); doc.setProducer("TeamPulse"); doc.setCreator("TeamPulse");
  let page!: PDFPage, y = 0;
  const fresh = () => { page = doc.addPage([A4.w, A4.h]); y = A4.h - M; };
  const room = (h: number) => { if (y - h < M + 14) fresh(); };
  const text = (s: string, o: { x?: number; size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(pdfSafe(s, o.font ?? reg), { x: o.x ?? M, y, size: o.size ?? 10, font: o.font ?? reg, color: o.color ?? INK });
  const right = (s: string, size: number, font: PDFFont, color: ReturnType<typeof rgb>) => {
    const t = pdfSafe(s, font); page.drawText(t, { x: A4.w - M - font.widthOfTextAtSize(t, size), y, size, font, color });
  };
  const rule = () => { page.drawLine({ start: { x: M, y }, end: { x: A4.w - M, y }, thickness: 0.6, color: LINE }); };

  const people = input.people.length ? input.people : [];
  if (!people.length) { fresh(); y -= 14; text("TeamPulse", { size: 11, font: bold, color: BLUE }); y -= 26; text("There is nothing to show for this period.", { size: 12 }); }
  for (const p of people) {
    fresh();
    text("TeamPulse record", { size: 10, font: bold, color: BLUE }); right(input.team, 10, reg, MUTED); y -= 28;
    text(p.name, { size: 20, font: bold }); y -= 18;
    text(`${p.title} · TeamPulse ID ${p.tpId}${p.neoId ? ` · NeoLife ID ${p.neoId}` : ""}`, { size: 10, color: MUTED }); y -= 14;
    text(`${input.heading} · ${periodText(p.months)} · made on ${input.generated}`, { size: 10, color: MUTED }); y -= 12;
    rule(); y -= 22;

    const s = paidSummary(p.months);
    if (s.due || p.months.some((m) => m.paid !== "na")) {
      text("Monthly responsibility", { size: 13, font: bold }); y -= 16;
      text(s.due ? `Paid ${s.paid} of ${s.due} month${s.due === 1 ? "" : "s"}${s.unpaid ? ` · not paid ${s.unpaid}` : ""}${s.none ? ` · no answer ${s.none}` : ""}` : "Nothing was due yet.", { size: 10, color: MUTED }); y -= 16;
      for (const m of [...p.months].reverse().filter((x) => x.paid !== "na")) {
        room(16);
        text(m.label, { size: 10 });
        const color = m.paid === "paid" ? GOOD : m.paid === "unpaid" ? BAD : m.paid === "none" ? WARN : MUTED;
        text(PAID_TEXT[m.paid], { x: M + 150, size: 10, font: bold, color });
        y -= 15;
      }
      y -= 8;
    }

    for (const m of p.months) {
      room(60); text(m.label, { size: 14, font: bold, color: BLUE }); y -= 8; rule(); y -= 16;
      if (!m.items.length) { text("Nothing was due this month.", { size: 10, color: MUTED }); y -= 18; continue; }
      for (const it of m.items) {
        room(34);
        text(it.title, { size: 11, font: bold });
        const note = it.state === "answered" ? `answered ${it.answeredOn}` : it.state === "missed" ? "no answer" : "open, no answer yet";
        right(note, 9, it.state === "answered" ? reg : bold, it.state === "answered" ? MUTED : it.state === "missed" ? BAD : WARN);
        y -= 14;
        for (const l of it.lines) {
          const items = Array.isArray(l.value) ? l.value : [l.value];
          room(14); text(`${l.label}:`, { x: M + 12, size: 9.5, color: MUTED });
          if (Array.isArray(l.value)) {
            y -= 13;
            for (const g of items) for (const [i, ln] of wrap(g, reg, 10, A4.w - 2 * M - 40).entries()) { room(13); text(`${i === 0 ? "-" : " "} ${ln}`, { x: M + 24, size: 10 }); y -= 13; }
          } else {
            const x = M + 12 + 172, lines = wrap(items[0], reg, 10, A4.w - M - x);
            for (const [i, ln] of lines.entries()) { if (i) room(13); text(ln, { x, size: 10 }); y -= 13; }
          }
        }
        y -= 8;
      }
      y -= 6;
    }
  }

  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    const t = pdfSafe(`TeamPulse · page ${i + 1} of ${pages.length}`, reg);
    pg.drawText(t, { x: A4.w / 2 - reg.widthOfTextAtSize(t, 8) / 2, y: 26, size: 8, font: reg, color: MUTED });
  });
  return doc.save();
}
