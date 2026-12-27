// NeoLife incentives for Nigeria, from the West Africa incentives book for January to December 2026.
// Pure: no database. Tested in incentives.test.ts. When the next book is out, replace the figures and the two dates.
// A person sees only the reward for their own next title, the monthly reward for the title they hold, and what is open to all.
import { RANKS, rankName } from "./rules";

/** update: 0 for a new book. Raise it by one when figures change during the year, so each title can be emailed again. */
export const BOOK = { year: 2026, update: 0, name: "2026 incentives book", endsOn: "2026-12-31", endsText: "31 December 2026" };

/** The once-only mark for "this person has had this title's email" from this edition of the figures. */
export const sentKind = (rank: number, update = BOOK.update) => `incentive-${rank}${update ? `-u${update}` : ""}`;

export const offerOpen = (today: string) => today <= BOOK.endsOn;

/** passed: the event's date has gone by. It is still listed, but never emailed as something to work for. */
export type Offer = { reward: string; title: string; how: string[]; passed?: boolean };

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
  how: ["Hold your title 6 months in a row with 25,000 QPV.", "Have 25 new distributors in your Director team, 3 of them sponsored by you.", "You pay your own travel.", "Only if you have not attended a leadership school or business building retreat before. Dates to be advised."],
};

const NEW_SAPPHIRE_SCHOOL: Offer = {
  reward: "Leadership school invitation, with meals and accommodation paid", title: "New Sapphire leadership school",
  how: ["Reach Sapphire Director and stay qualified 3 months in a row.", "You pay your own travel.", "Only if you have not attended a leadership school or business building retreat before. Dates to be advised."],
};

const PURSUIT: Offer = {
  reward: "VIP trip to South Africa, travel and accommodation paid", title: "Presidential Pursuit for new Ruby Directors", passed: true,
  how: ["Step up to Ruby Director for the first time and stay qualified 3 months in a row.", "The trips were in February and August 2026. Only if you have not attended before."],
};

const EGYPT: Offer = {
  reward: "Luxury vacation in Egypt, with discounts on air travel and accommodation", title: "World Team and President's Team vacation", passed: true,
  how: ["Keep your title or step up during the incentive period.", "The trip was 21 to 25 May 2026."],
};

function amsterdam(rank: number): Offer {
  const how = rank >= 14
    ? ["Keep your title: free air travel and accommodation."]
    : [
        ...(rank <= 13 ? ["Free accommodation: qualified pay status at your title 4 of the 8 months."] : []),
        "Free air travel and accommodation: qualified pay status at your title 6 of the 8 months.",
        "A new 5 Ruby or higher earns both with one more month at the new title. A new 4 Ruby gets free accommodation and 25% of air travel for each extra month, and both in full with 4 of the 8 months.",
      ];
  return { reward: "Diamond Experience in Amsterdam", title: "Global Diamond Experience", passed: true, how: [...how, "Counted January to August 2026. The trip was 11 to 15 September 2026."] };
}

/** President's Team consistency cash, by title: 6 of 12 months, 9 of 12 months. */
const CASH: Record<number, [number, number]> = {
  10: [1_200_000, 2_400_000], 11: [1_800_000, 3_600_000], 12: [2_400_000, 4_800_000], 13: [3_600_000, 7_200_000],
  14: [4_050_000, 8_100_000], 15: [4_800_000, 9_750_000], 16: [6_000_000, 12_000_000],
};
/** Emerald Director development bonus: for 8 to 13, 14 to 19, 20 to 29, and 30 or more new Emerald Directors. */
const developBonus = (rank: number): [number, number, number, number] =>
  rank <= 11 ? [1_680_000, 2_688_000, 4_032_000, 6_720_000]
    : rank <= 13 ? [2_688_000, 4_032_000, 6_048_000, 12_096_000]
      : rank <= 15 ? [4_368_000, 6_720_000, 13_440_000, 26_880_000]
        : [6_048_000, 8_736_000, 16_800_000, 40_320_000];

function consistencyCash(rank: number): Offer {
  const [six, nine] = CASH[rank];
  return {
    reward: `${naira(six)} or ${naira(nine)}`, title: "President's Team consistency cash",
    how: [`${naira(six)} for 6 qualified months out of 12, ${naira(nine)} for 9 out of 12, at the title you held in January 2026.`, "Develop 6 or more new Emerald Directors in your President's Team developing group."],
  };
}

function emeraldDevelopment(rank: number): Offer {
  const [a, b, c, d] = developBonus(rank);
  return {
    reward: `up to ${naira(d)}`, title: "Emerald Director development bonus",
    how: [`New Emerald Directors in your developing group: 8 to 13 pays ${naira(a)}, 14 to 19 pays ${naira(b)}, 20 to 29 pays ${naira(c)}, 30 or more pays ${naira(d)}.`, "A new Emerald Director is someone reaching that title for the first time. Paid at the President's Team title you hold in December 2026."],
  };
}

function silverado(to: number): Offer {
  const trip = to >= 16 ? "An exclusive trip on the Silverado yacht" : to >= 14 ? "A trip on the Silverado yacht with other step ups" : "A trip on the Silverado yacht in North America with other step ups";
  return {
    reward: trip, title: "Silverado yacht for Diamond step ups",
    how: [`Step up to ${rankName(to)} and keep it 3 months in a row.`, "Includes return flights for you and your spouse, 4 nights in five-star accommodation, ground transport, private chef and excursions.", "Only if you have not attended before."],
  };
}

const TOP_UP: Offer = {
  reward: "a share of a bonus pool", title: "Diamond Director Top Up bonus",
  how: ["Keep 1 Diamond Director or higher every month (a new Diamond who earns a step up bonus keeps Diamond status for all the months left in the year).", "Have 6 or more qualified Sapphire Director legs for at least 6 of the 12 months."],
};

const PROFIT_SHARING: Offer = {
  reward: "a share of the profit pool", title: "Founder's Profit Sharing Pool",
  how: ["For 3 Diamond Directors and above who develop leaders and invest in their organisation."],
};

const THREE_IN_30: Offer = {
  reward: "18 PV of free product", title: "3 in 30, open to everyone",
  how: ["Sponsor 3 new distributors in one sales month, each with 100 PPV that month.", "Do at least 100 PPV yourself in the same month.", "You can earn it again every time you do it."],
};

const only = (list: (Offer | null | false)[]) => list.filter((o): o is Offer => !!o);

/** What can be earned by reaching a title. */
export function toReach(to: number): Offer[] {
  if (to < 1 || to >= RANKS.length) return [];
  return only([stepUp(to - 1), to === 6 && NEW_SAPPHIRE_SCHOOL, to === 7 && PURSUIT, to >= 12 && silverado(to)]);
}

/** What can be earned while holding a title. */
export function whileHolding(rank: number): Offer[] {
  return only([monthly(rank), rank === 5 && SCHOOL, rank >= 6 && EGYPT, rank >= 10 && amsterdam(rank), rank >= 10 && consistencyCash(rank), rank >= 10 && emeraldDevelopment(rank), rank >= 12 && TOP_UP, rank >= 14 && PROFIT_SHARING]);
}

/** Everything that applies to one person: their next title, their own title, and what is open to all. */
export function offersFor(rank: number): Offer[] {
  return [...toReach(rank + 1), ...whileHolding(rank), THREE_IN_30];
}

export const OPEN_TO_ALL = THREE_IN_30;

function encouragement(rank: number): string {
  if (rank === 0) return "Every leader in NeoLife started exactly where you are. Start with one name today. We believe you can do it.";
  if (rank < 4) return "You have already proved you can grow. Your next title is within reach. Take one person along with you this week.";
  if (rank < 6) return "People are watching how you lead. Stay consistent, and raise the next leader beside you.";
  return "Your team rises when you do. Keep your legs strong, keep teaching, and go for the next title.";
}

export function incentiveEmail(rank: number): { subject: string; html: string } {
  const offers = offersFor(rank).filter((o) => !o.passed);
  const first = offers[0];
  const list = offers.map((o) => `<p style="margin:18px 0 4px"><b>${o.title}: ${o.reward}</b></p><ul>${o.how.map((h) => `<li>${h}</li>`).join("")}</ul>`).join("");
  return {
    subject: `NeoLife incentive: ${first.reward} for you`,
    html: `<p>As a ${rankName(rank)}, this is what NeoLife offers for your next step.</p>${list}<p style="margin-top:18px"><b>${encouragement(rank)}</b></p><p style="font-size:13px;color:#6B7799">From the NeoLife West Africa ${BOOK.name}, which ends on ${BOOK.endsText}. NeoLife may change incentives, and what you earn depends on your results.</p>`,
  };
}
