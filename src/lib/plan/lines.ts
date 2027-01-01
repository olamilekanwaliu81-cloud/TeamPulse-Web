// The text of a PDF as lines, top to bottom. Cells of a table row are joined with " | ". Free: no outside service.
import { getDocumentProxy } from "unpdf";

type Item = { str: string; width: number; transform: number[]; box?: boolean };

type Box = { fieldType?: string; fieldValue?: unknown; rect: number[] };

/** With `boxes`, what was typed into the boxes of a form is included beside its printed label, and an empty box says "(blank)". */
export async function linesFromPdf(bytes: Uint8Array, { boxes = false } = {}): Promise<string[]> {
  try {
    const doc = await getDocumentProxy(new Uint8Array(bytes)); // a copy: the reader takes ownership of what it is given
    const out: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const typed: Item[] = !boxes ? [] : ((await page.getAnnotations()) as Box[])
        .filter((a) => a.fieldType === "Tx" || a.fieldType === "Ch")
        .map((a) => ({ box: true, str: [a.fieldValue ?? ""].flat().join(", ").replace(/\s+/g, " ").trim() || "(blank)", width: a.rect[2] - a.rect[0], transform: [1, 0, 0, 1, a.rect[0], a.rect[3] - Math.min(12, (a.rect[3] - a.rect[1]) * 0.7)] }));
      const items = [...(content.items as Item[]), ...typed].filter((i) => i.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
      const rows: { y: number; cells: Item[] }[] = [];
      for (const i of items) {
        const row = rows.find((r) => Math.abs(r.y - i.transform[5]) < 3);
        if (row) row.cells.push(i);
        else rows.push({ y: i.transform[5], cells: [i] });
      }
      for (const row of rows) {
        let text = "", end: number | null = null, box = false;
        for (const i of row.cells.sort((a, b) => a.transform[4] - b.transform[4])) {
          if (end !== null) text += i.box || box || i.transform[4] - end > 10 ? " | " : i.transform[4] - end > 1 ? " " : "";
          text += i.str;
          end = i.transform[4] + i.width;
          box = !!i.box;
        }
        out.push(text.replace(/[ \t]+/g, " ").trim().slice(0, boxes ? 2000 : 400));
      }
    }
    return out.slice(0, 2000);
  } catch {
    return []; // not a PDF we can open
  }
}
