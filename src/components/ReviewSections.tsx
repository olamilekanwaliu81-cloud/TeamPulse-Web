import { sections } from "@/lib/plan/goals";

/** A goal review laid out to be read: two parts, each with its points under headings. */
export function ReviewSections({ strengths, work }: { strengths: string[]; work: string[] }) {
  return (
    <>
      {([["What is good", strengths, "good"], ["Areas to work on", work, "warn"]] as const).map(([title, points, tone]) => points.length > 0 && (
        <div key={tone} style={{ marginTop: 16 }}>
          <p><span className={`pill ${tone}`}>{title}</span></p>
          {sections(points).map((s) => (
            <div key={s.title} style={{ marginTop: 12 }}>
              <h4 style={{ margin: "0 0 4px" }}>{s.title}</h4>
              <ul style={{ margin: 0 }}>{s.points.map((x, i) => <li key={i} style={{ margin: "4px 0", lineHeight: 1.55 }}>{x}</li>)}</ul>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
