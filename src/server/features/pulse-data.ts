import type { OrgSpec, SiteSpec } from "../orgs";
import type { Source } from "../portal/types";

// The daily pulse: last week day by day, by site, with what the guests said. Demonstration
// figures are built from the group's sites and are deterministic. Money is integer pence.

export interface PulseDay {
  date: string; sales: number; budget: number; lastWeek: number; lastYear: number;
  covers: number; spendPerHead: number; weather: { condition: string; tempC: number };
}
export interface Review { stars: number; text: string; date: string; source: "Google" }
export interface SitePulse {
  siteId: string; name: string; area: string; days: PulseDay[]; // oldest first, ending yesterday
  reviews: { average: number; count: number; recent: Review[] } | null; // null: not read from the product yet
  mysteryDiner: { score: number; visited: string; note: string } | null;
}
export interface Pulse { source: Source; yesterday: string; days: string[]; sites: SitePulse[] }

// The seven days ending yesterday (Sunday 29 November 2026).
export const PULSE_DAYS = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 10, 23 + i)).toISOString().slice(0, 10));
// Share of a week's takings by day, Monday first.
const WEEKDAY = [0.1, 0.11, 0.13, 0.15, 0.19, 0.2, 0.12];
const WEATHER: [string, number][] = [["Overcast", 8], ["Light rain", 7], ["Sunny spells", 9], ["Heavy rain", 6], ["Clear", 5], ["Cold and bright", 4], ["Drizzle", 7]];
const PRAISE = [
  "Lovely Sunday lunch, the team were brilliant with our two young children.",
  "Best fish we have had outside the coast. Will be back for the Christmas menu.",
  "Booked for a work do and everything ran to time. Great value set menu.",
  "Friendly bar staff and a proper pint. The fire was lit, which made the evening.",
  "Food was excellent; the dessert took a while but the manager came over to explain.",
];
const GRUMBLE = [
  "Waited 25 minutes for mains on a busy Saturday, though the food was good when it came.",
  "Music a bit loud for conversation. Otherwise a solid evening.",
  "Card machine was down so we had to pay at the bar.",
];

// A small deterministic number from a string, so each site has its own character.
export function seed(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967295;
}

function sitePulse(s: SiteSpec, k: number): SitePulse {
  const r = seed(s.id);
  const days = PULSE_DAYS.map((date, i) => {
    const w = WEEKDAY[i];
    const wobble = 1 + (seed(s.id + date) - 0.45) * 0.18;
    const sales = Math.round(s.base * 1.1 * w * wobble);
    const budget = Math.round(s.base * 1.036 * w);
    const lastWeek = Math.round(s.base * 1.06 * w * (1 + (seed(date + s.id) - 0.5) * 0.12));
    const lastYear = Math.round(s.base * 1.0 * w * (0.92 + r * 0.06));
    const covers = Math.max(1, Math.round((s.covers * 3.4 * w) * (1 + (seed(s.name + date) - 0.5) * 0.1)));
    const [condition, t] = WEATHER[(i + k) % WEATHER.length];
    return { date, sales, budget, lastWeek, lastYear, covers, spendPerHead: Math.round(sales / covers), weather: { condition, tempC: t + Math.round(r * 3) } };
  });
  const average = Math.round((4.1 + r * 0.7) * 10) / 10;
  return {
    siteId: s.id, name: s.name, area: s.area, days,
    reviews: {
      average, count: 180 + Math.round(r * 900),
      recent: [
        { stars: 5, text: PRAISE[(k + Math.floor(r * 5)) % PRAISE.length], date: "2026-11-29", source: "Google" },
        { stars: r > 0.5 ? 3 : 4, text: GRUMBLE[(k + Math.floor(r * 3)) % GRUMBLE.length], date: "2026-11-28", source: "Google" },
      ],
    },
    // Mystery diner visits start once a site has traded 18 months, so a newer one has no score.
    mysteryDiner: s.opened >= "2025-05-30" ? null : { score: 78 + Math.round(r * 18), visited: `2026-11-${String(10 + (k * 3) % 15).padStart(2, "0")}`, note: r > 0.5 ? "Strong welcome and table service; drinks took longer than standard." : "Food and cleanliness to standard; upselling of sides was missed." },
  };
}

export function buildPulse(o: OrgSpec, asAt: string): Pulse {
  return {
    source: { product: "insights", live: false, asAt },
    yesterday: PULSE_DAYS[6], days: PULSE_DAYS,
    sites: o.sites.map((s, k) => sitePulse(s, k)),
  };
}

// Totals across the sites shown, by day, for the strip at the top.
export function pulseTotals(p: Pulse) {
  return p.days.map((date, i) => {
    const t = { date, sales: 0, budget: 0, lastWeek: 0, lastYear: 0, covers: 0 };
    for (const s of p.sites) { const d = s.days[i]; if (!d) continue; t.sales += d.sales; t.budget += d.budget; t.lastWeek += d.lastWeek; t.lastYear += d.lastYear; t.covers += d.covers; }
    return t;
  });
}
