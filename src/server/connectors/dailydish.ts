import "server-only";
import type { OrgRefs } from "../orgs";
import type { PulseDay } from "../features/pulse-data";
import { productFetch, toPence } from "./http";

// WS Insights Daily Dish (src/lib/daily-dish-report/BG.ts, LW, LY). Each report is a list
// of daily rows plus a Total row: date, week_day, temp, sales, budget, budget_var,
// budget_var_percentage, covers, asph. BG compares with budget, LW with last week, LY
// with last year; WS One reads all three and joins them by date.
// POST /api/daily-dish/daily-sales-report/{BG|LW|LY} body {filter:{client,organization,sites,from,to}}
// POST /api/daily-dish/weekly-sales-recap for weather and the week's covers.

export interface DailyDishRow {
  date: string; week_day?: string; temp?: number | string | null; sales: number | string;
  budget?: number | string | null; budget_var?: number | string | null; covers?: number | string | null; asph?: number | string | null;
  weather?: string | null;
}

const isTotal = (r: DailyDishRow) => !/^\d{4}-\d{2}-\d{2}/.test(String(r.date));

// Joins the three reports into WS One's day. A comparison the report does not hold is
// nought only where the product sent nought; a missing row stays out of the week.
export function mapDailyRows(bg: DailyDishRow[], lw: DailyDishRow[], ly: DailyDishRow[]): PulseDay[] {
  const byDate = (rows: DailyDishRow[]) => new Map(rows.filter((r) => !isTotal(r)).map((r) => [String(r.date).slice(0, 10), r]));
  const L = byDate(lw), Y = byDate(ly);
  return bg.filter((r) => !isTotal(r)).map((r) => {
    const date = String(r.date).slice(0, 10);
    const sales = toPence(r.sales);
    const covers = Number(r.covers ?? 0);
    return {
      date, sales, budget: toPence(r.budget ?? 0),
      lastWeek: toPence(L.get(date)?.sales ?? 0), lastYear: toPence(Y.get(date)?.sales ?? 0),
      covers, spendPerHead: r.asph !== undefined && r.asph !== null ? toPence(r.asph) : covers ? Math.round(sales / covers) : 0,
      weather: { condition: r.weather ?? "", tempC: Number(r.temp ?? 0) },
    };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export async function liveDailyBySite(refs: OrgRefs, siteId: string, from: string, to: string): Promise<PulseDay[]> {
  const filter = { client: refs.insightsClientId, organization: refs.insightsOrganisationIds, sites: [siteId], from, to };
  const get = (k: "BG" | "LW" | "LY") => productFetch<{ rows?: DailyDishRow[] } | DailyDishRow[]>("insights", `/api/daily-dish/daily-sales-report/${k}`, { method: "POST", body: { filter } })
    .then((x) => (Array.isArray(x) ? x : x.rows ?? []));
  const [bg, lw, ly] = await Promise.all([get("BG"), get("LW"), get("LY")]);
  return mapDailyRows(bg, lw, ly);
}
