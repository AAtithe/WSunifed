import type { OrgSpec } from "../orgs";

// A new site or a refurbishment: its capital budget against what is committed and spent,
// its pre-opening costs kept apart (FRS 102 section 17 keeps them out of an asset's cost,
// so they go through the profit and loss as they are incurred), its milestones and the
// risk to the opening date. Pure and deterministic; money in integer pence.

export interface ProjectLine { category: string; budget: number; committed: number; spent: number; note?: string }
export type MilestoneState = "done" | "doing" | "todo" | "at_risk";
export interface Milestone { label: string; due: string; state: MilestoneState; note?: string }
export interface Variation { id: string; category: string; amount: number; reason: string; raisedBy: string; raisedOn: string }

export interface Project {
  code: string; name: string; kind: "New site" | "Refurbishment"; place: string;
  startedOn: string; closedFrom?: string; openOn: string;
  risk: { level: "on_track" | "at_risk" | "late"; says: string };
  capital: ProjectLine[]; preOpening: ProjectLine[];
  milestones: Milestone[];
  variations: Variation[];
  spend: { labels: string[]; actual: number[]; budget: number[]; actualCount: number }; // cumulative capital spend by month
  lostTrading?: { weeks: number; sales: number; profit: number };
}

const L = (category: string, budget: number, committed: number, spent: number, note?: string): ProjectLine => ({ category, budget, committed, spent, ...(note ? { note } : {}) });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];

// Cumulative spend phased over the months of the project, actual to November 2026.
function curve(startY: number, startM: number, months: number, total: number, spentSoFar: number, weights: number[]) {
  const labels: string[] = [], budget: number[] = [], actual: number[] = [];
  const wsum = weights.reduce((a, b) => a + b, 0);
  let cb = 0, actualCount = 0;
  for (let i = 0; i < months; i++) {
    const y = startY + Math.floor((startM + i) / 12), m = (startM + i) % 12;
    labels.push(`${MONTHS[m]} ${String(y).slice(2)}`);
    cb += Math.round((total * weights[i]) / wsum);
    budget.push(i === months - 1 ? total : cb);
    if (y < 2026 || (y === 2026 && m <= 10)) actualCount = i + 1;
  }
  // Actual follows the budget's shape, a little behind, landing on what has been spent.
  for (let i = 0; i < months; i++) actual.push(i < actualCount ? Math.round((budget[i] * spentSoFar) / budget[actualCount - 1]) : 0);
  // The forecast runs from what has been spent to what is committed plus the rest of the budget.
  for (let i = actualCount; i < months; i++) actual[i] = Math.round(spentSoFar + ((total - spentSoFar) * (i - actualCount + 1)) / (months - actualCount));
  return { labels, actual, budget, actualCount };
}

export function buildProject(o: OrgSpec): Project {
  if (o.id === "nti") {
    const capital = [
      L("Bar refit", 9_800_000, 9_650_000, 1_200_000),
      L("Kitchen refit", 7_400_000, 7_900_000, 900_000, "Extraction found below standard on survey; a variation is waiting"),
      L("Furniture and fittings", 6_200_000, 4_100_000, 0),
      L("Roof and building fabric", 5_500_000, 5_500_000, 2_750_000),
      L("Professional fees", 2_600_000, 2_600_000, 1_480_000),
      L("Contingency", 3_000_000, 0, 0),
    ];
    const total = capital.reduce((a, l) => a + l.budget, 0), spent = capital.reduce((a, l) => a + l.spent, 0);
    return {
      code: "ILK-R", name: "The Hare, Ilkley: refurbishment", kind: "Refurbishment", place: "Ilkley, Yorkshire",
      startedOn: "2026-09-01", closedFrom: "2027-01-05", openOn: "2027-02-12",
      risk: { level: "on_track", says: "On course to reopen on 12 Feb. Roof works finished a week early, which absorbs the extraction variation." },
      capital,
      preOpening: [
        L("Retraining the team on the new menu", 680_000, 0, 0),
        L("Relaunch marketing", 950_000, 300_000, 0),
        L("Wages kept on while closed", 2_400_000, 0, 0, "The team stays paid through the closure to keep them"),
      ],
      milestones: [
        { label: "Design signed off", due: "2026-09-12", state: "done" },
        { label: "Roof and building fabric", due: "2026-11-27", state: "done", note: "Finished a week early" },
        { label: "Furniture ordered", due: "2026-12-11", state: "doing" },
        { label: "Pub closes for the works", due: "2027-01-05", state: "todo" },
        { label: "Bar and kitchen fitted", due: "2027-02-02", state: "todo" },
        { label: "Extraction upgraded", due: "2027-01-29", state: "at_risk", note: "Waiting on the variation below" },
        { label: "Team retrained", due: "2027-02-09", state: "todo" },
        { label: "Reopens", due: "2027-02-12", state: "todo" },
      ],
      variations: [{ id: "v-ilk-1", category: "Kitchen refit", amount: 500_000, reason: "Replace the extraction canopy and fan to meet the insurer's standard, found on survey.", raisedBy: "Hannah Reid", raisedOn: "2026-11-24" }],
      spend: curve(2026, 8, 6, total, spent, [2, 3, 2, 2, 5, 6]),
      lostTrading: { weeks: 5.5, sales: Math.round(2_480_000 * 5.5), profit: Math.round(2_480_000 * 5.5 * 0.16) },
    };
  }
  const capital = [
    L("Building works", 48_000_000, 46_500_000, 31_200_000),
    L("Kitchen equipment", 26_000_000, 27_400_000, 9_800_000, "Committed over budget: a variation is waiting for approval"),
    L("Bar and cellar", 9_500_000, 9_200_000, 3_100_000),
    L("Furniture and fit-out", 21_000_000, 18_600_000, 4_200_000),
    L("Professional fees", 8_500_000, 8_500_000, 6_900_000),
    L("IT, tills and sound", 4_200_000, 2_100_000, 0),
    L("Contingency", 10_000_000, 0, 0),
  ];
  const total = capital.reduce((a, l) => a + l.budget, 0), spent = capital.reduce((a, l) => a + l.spent, 0);
  const place = "Cheltenham";
  return {
    code: "CHL", name: `${place}: new site`, kind: "New site", place: `${place}, Gloucestershire`,
    startedOn: "2026-06-15", openOn: "2027-03-06",
    risk: { level: "at_risk", says: "The combi ovens are three weeks late from the maker. If the kitchen is not installed by 5 Feb, the opening moves. The supplier has offered loan units for the training fortnight." },
    capital,
    preOpening: [
      L("Recruitment", 1_800_000, 1_200_000, 450_000),
      L("Training wages", 4_200_000, 0, 0, "Two weeks for 38 people before the doors open"),
      L("Launch marketing", 2_500_000, 900_000, 300_000),
      L("Rent before opening", 6_000_000, 6_000_000, 4_500_000, "Six months from the lease date; rent-free ends in April"),
      L("Rates and utilities before opening", 900_000, 400_000, 350_000),
    ],
    milestones: [
      { label: "Lease signed", due: "2026-06-15", state: "done" },
      { label: "Planning and listed building consent", due: "2026-07-30", state: "done" },
      { label: "Strip-out finished", due: "2026-09-18", state: "done" },
      { label: "General manager and head chef appointed", due: "2026-11-20", state: "done", note: "Both start on 11 Jan" },
      { label: "Building works finished", due: "2026-12-18", state: "doing" },
      { label: "Premises licence hearing", due: "2027-01-14", state: "todo" },
      { label: "Kitchen installed", due: "2027-01-22", state: "at_risk", note: "Combi ovens three weeks late" },
      { label: "Team of 38 recruited", due: "2027-02-12", state: "todo" },
      { label: "Training fortnight", due: "2027-02-17", state: "todo" },
      { label: "Friends and family nights", due: "2027-03-03", state: "todo" },
      { label: "Opens", due: "2027-03-06", state: "todo" },
    ],
    variations: [{ id: "v-chl-1", category: "Kitchen equipment", amount: 1_400_000, reason: "A larger blast chiller and a second combi oven, so the kitchen can serve the private dining room at the same time as the restaurant.", raisedBy: o.team[0].name, raisedOn: "2026-11-26" }],
    spend: curve(2026, 5, 10, total, spent, [3, 4, 6, 7, 7, 6, 5, 6, 5, 3]),
  };
}

// What a decided variation does: approved, it is drawn from the contingency into its line's
// budget; declined, nothing moves. The total budget never changes.
export function applyVariations(p: Project, decided: Map<string, { state: string }>): Project {
  const capital = p.capital.map((l) => ({ ...l }));
  for (const v of p.variations) {
    if (decided.get("variation:" + v.id)?.state !== "approved") continue;
    const line = capital.find((l) => l.category === v.category), cont = capital.find((l) => l.category === "Contingency");
    if (!line || !cont) continue;
    line.budget += v.amount; cont.budget -= v.amount;
    line.note = `Variation of £${(v.amount / 100).toLocaleString("en-GB")} approved, drawn from the contingency`;
  }
  return { ...p, capital };
}

export const totals = (lines: ProjectLine[]) => lines.reduce((a, l) => ({ budget: a.budget + l.budget, committed: a.committed + l.committed, spent: a.spent + l.spent }), { budget: 0, committed: 0, spent: 0 });
