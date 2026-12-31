import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { NEOLIFE_DOCS } from "@/lib/neolife";

export const metadata = { title: "NeoLife document" };

export default async function NeolifeDoc({ params }: { params: Promise<{ doc: string }> }) {
  await requireAdmin();
  const { doc } = await params;
  const d = Object.hasOwn(NEOLIFE_DOCS, doc) ? NEOLIFE_DOCS[doc] : undefined;
  if (!d) notFound();
  return (
    <>
      <div className="head"><div><h2>{d.label}</h2><p className="sub" style={{ margin: "2px 0 0" }}><Link href="/incentives">← Back to incentives</Link></p></div></div>
      {/* Some phones show only the first page, or nothing, in a frame. This link shows the whole file in this tab. */}
      <p className="sub">Can&apos;t see every page? <a href={d.url}>Open the full document</a>, then press Back to return.</p>
      <iframe src={d.url} title={d.label} style={{ width: "100%", height: "78vh", border: "1px solid #e3e8f5", borderRadius: 16, background: "#fff" }} />
    </>
  );
}
