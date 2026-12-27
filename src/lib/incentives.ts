// NeoLife incentives for Nigeria, from the West Africa incentives book for January to December 2026.
// Pure: no database. Tested in incentives.test.ts. When the next book is out, replace the figures and the two dates.
// A person sees only the reward for their own next title, the monthly reward for the title they hold, and what is open to all.
import { RANKS, rankName } from "./rules";

export const BOOK = { year: 2026, name: "2026 incentives book", endsOn: "2026-12-31", endsText: "31 December 2026" };

export const offerOpen = (today: string) => today <= BOOK.endsOn;

export type Offer = { reward: string; title: string; how: string[] };

/** Step-up bonus in naira, by the title stepped up to. */
const STEP_UP: Record<number, number> = {
  1: 11_000, 2: 22_000, 3: 44_000, 4: 68_000, 5: 68_000, 6: 400_000, 7: 700_000, 8: 1_300_000, 9: 1_900_000,
  10: 2_500_000, 11: 3_800_000, 12: 6_000_000, 13: 9_000_000, 14: 12_000_000, 15: 15_000_000, 16: 18_000_000,
};
const naira = (v: number) => `₦${v.toLocaleString("en-US")}`;

function reach(to: number): string {
  const r = RANKS[to];
  return r.need ? `Reach ${r.name}: ${r.need}, with 4,000 QPV a month and at least 100 PPV.` : `Reach ${r.name}: ${r.qpv.toLocaleString("en-US")} QPV in a month, with at least 100 PPV.`;
}

function stepUp(rank: number): Offer | null {
  const to = rank + 1;
  if (!STEP_UP[to]) return null;
  const how = [reach(to)];
  if (to === 1) how.push("Sponsor 1 new distributor with 100 PV in your first full 6 months.", "Paid the first time you reach this title.");
  else if (to === 2) how.push("Sponsor 2 more new distributors with 100 PV in your first full 6 months (3 in total).", "Paid the first time you reach this title.");
  else if (to === 3) how.push("Sponsor 2 more new distributors with 100 PV in your first full 6 months (5 in total).", "Paid the first time you reach this title.");
  else if (to === 4) how.push("The month after, do 100 PPV and 4,000 QPV, and sponsor 1 new distributor in that same month.", "Paid once only.");
  else if (to === 5) how.push("Sponsor 1 new distributor in the month you step up.", "Paid the first time you reach this title.");
  else how.push("Stay qualified 3 months in a row. The month you step up counts as the first.", "Paid once for each title. A step up made in 2026 must finish its 3 months before June 2027.");
  return { reward: naira(STEP_UP[to]), title: `Step up to ${rankName(to)}`, how };
}

function monthly(rank: number): Offer | null {
  if (rank < 5) return null;
  const amount = rank <= 6 ? 100_000 : rank <= 9 ? 120_000 : 150_000;
  const how = rank === 5
    ? ["Qualify as Emerald Director 2 months in a row (100 PPV and 4,000 QPV each month).",
       "In the 3rd month do 100 PPV and 5,000 QPV, and sponsor 1 new distributor with 100 PPV.",
       "Earn it again every month you do the same. Below 4,000 QPV, qualify 2 months again first."]
    : [`Qualify at ${rankName(rank)} for at least 2 months first.`,
       "In the 3rd month do 100 PPV and 5,000 QPV at your title, and sponsor 1 new distributor with 100 PPV.",
       "Below 4,000 QPV or your title, qualify 2 months again first."];
  return { reward: `${naira(amount)} a month`, title: `Stay strong as ${rankName(rank)}`, how };
}

const SCHOOL: Offer = {
  reward: "Leadership school invitation, with meals and accommodation paid", title: "Emerald leadership school",
  how: ["Hold your title 6 months in a row with 25,000 QPV.", "Have 25 new distributors in your Director team, 3 of them sponsored by you.", "You pay your own travel."],
};

const THREE_IN_30: Offer = {
  reward: "18 PV of free product", title: "3 in 30, open to everyone",
  how: ["Sponsor 3 new distributors in one sales month, each with 100 PPV that month.", "Do at least 100 PPV yourself in the same month.", "You can earn it again every time you do it."],
};

export function offersFor(rank: number): Offer[] {
  return [stepUp(rank), monthly(rank), rank === 5 ? SCHOOL : null, THREE_IN_30].filter((o): o is Offer => o !== null);
}

function encouragement(rank: number): string {
  if (rank === 0) return "Every leader in NeoLife started exactly where you are. Start with one name today. We believe you can do it.";
  if (rank < 4) return "You have already proved you can grow. Your next title is within reach. Take one person along with you this week.";
  if (rank < 6) return "People are watching how you lead. Stay consistent, and raise the next leader beside you.";
  return "Your team rises when you do. Keep your legs strong, keep teaching, and go for the next title.";
}

export function incentiveEmail(rank: number): { subject: string; html: string } {
  const offers = offersFor(rank);
  const first = offers[0];
  const list = offers.map((o) => `<p style="margin:18px 0 4px"><b>${o.title}: ${o.reward}</b></p><ul>${o.how.map((h) => `<li>${h}</li>`).join("")}</ul>`).join("");
  return {
    subject: `NeoLife incentive: ${first.reward} for you`,
    html: `<p>As a ${rankName(rank)}, this is what NeoLife offers for your next step.</p>${list}<p style="margin-top:18px"><b>${encouragement(rank)}</b></p><p style="font-size:13px;color:#6B7799">From the NeoLife West Africa ${BOOK.name}, which ends on ${BOOK.endsText}. NeoLife may change incentives, and what you earn depends on your results.</p>`,
  };
}
