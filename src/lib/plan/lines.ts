// The text of a PDF as lines, top to bottom. Cells of a table row are joined with " | ". Free: no outside service.
import { getDocumentProxy } from "unpdf";

type Item = { str: string; width: number; transform: number[] };

export async function linesFromPdf(bytes: Uint8Array): Promise<string[]> {
  try {
    const doc = await getDocumentProxy(new Uint8Array(bytes)); // a copy: the reader takes ownership of what it is given
    const out: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
      const content = await (await doc.getPage(p)).getTextContent();
      const items = (content.items as Item[]).filter((i) => i.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
      const rows: { y: number; cells: Item[] }[] = [];
      for (const i of items) {
        const row = rows.find((r) => Math.abs(r.y - i.transform[5]) < 3);
        if (row) row.cells.push(i);
        else rows.push({ y: i.transform[5], cells: [i] });
      }
      for (const row of rows) {
        let text = "", end: number | null = null;
        for (const i of row.cells.sort((a, b) => a.transform[4] - b.transform[4])) {
          if (end !== null) text += i.transform[4] - end > 10 ? " | " : i.transform[4] - end > 1 ? " " : "";
          text += i.str;
          end = i.transform[4] + i.width;
        }
        out.push(text.replace(/[ \t]+/g, " ").trim().slice(0, 400));
      }
    }
    return out.slice(0, 2000);
  } catch {
    return []; // not a PDF we can open
  }
}
