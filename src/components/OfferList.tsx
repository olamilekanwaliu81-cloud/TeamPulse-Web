import type { Offer } from "@/lib/incentives";

export function OfferList({ offers }: { offers: Offer[] }) {
  return (
    <>{offers.map((o) => (
      <div key={o.title} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
        <p><b>{o.title}: {o.reward}</b> {o.passed && <span className="pill">Date passed</span>}</p>
        <ul>{o.how.map((h) => <li key={h}>{h}</li>)}</ul>
      </div>
    ))}</>
  );
}
