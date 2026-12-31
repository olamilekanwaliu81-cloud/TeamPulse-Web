// The leader's NeoLife links. TeamPulse never holds a NeoLife password: the sites below ask for it themselves.
const Z = "https://s3.us-east-1.amazonaws.com/static.gnld.com/za/page/common/pdflib";

// Public documents, shown inside TeamPulse.
export const NEOLIFE_DOCS: Record<string, { label: string; url: string }> = {
  "compensation-plan": { label: "Compensation plan", url: `${Z}/marketing/2026/CompensationPlan_en.pdf` },
  "incentives-book": { label: "2026 incentives book", url: `${Z}/incentives/2026/IncentivesBook_ENG_2026_WA.pdf` },
};

// These refuse to be shown inside another site (X-Frame-Options), so they are ordinary links.
export const NEOLIFE_SITES = [
  ["My NeoLife website", "https://shopneolife.com/waliuolamilekan"],
  ["My back office", "https://myoffice.neolife.com/"],
  ["Resource library", "https://myoffice.neolife.com/resources/resourcelist"],
];
