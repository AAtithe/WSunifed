import "server-only";
import type { OrgRefs } from "../orgs";
import { productFetch, toPence } from "./http";

// WS Insights' outturn and forecasting (WilliamsStanleyCo/ws-insights-frontend):
//   POST /api/finance-pack/outturn  {filter:{client,organization,sites,year}}
//        -> lines with ytd_amount, rest_of_year_amount, outturn_amount, budget_amount (pounds)
//   GET  /api/forecasting            forecast models, scenarios and versions
// Read with the client's MCP OAuth token, as every finance-pack route accepts.

export interface InsightsOutturnLine { header: string; ytd_amount: number | string; rest_of_year_amount: number | string; outturn_amount: number | string; budget_amount: number | string }
export interface OutturnLine { line: string; ytd: number; restOfYear: number; outturn: number; budget: number }

export function mapOutturn(lines: InsightsOutturnLine[]): OutturnLine[] {
  return lines.map((l) => {
    const ytd = toPence(l.ytd_amount), rest = toPence(l.rest_of_year_amount), outturn = toPence(l.outturn_amount);
    if (ytd + rest !== outturn) throw new Error(`Outturn for ${l.header} does not add up: ${ytd} + ${rest} is not ${outturn}`);
    return { line: l.header, ytd, restOfYear: rest, outturn, budget: toPence(l.budget_amount) };
  });
}

export interface InsightsForecastVersion { id: string | number; name: string; status: string; approved_at?: string | null; scenario?: string }

export async function liveOutturn(refs: OrgRefs, year: number): Promise<OutturnLine[]> {
  const filter = { client: refs.insightsClientId, organization: refs.insightsOrganisationIds, sites: [], year };
  const r = await productFetch<{ lines?: InsightsOutturnLine[] } | InsightsOutturnLine[]>("insights", "/api/finance-pack/outturn", { method: "POST", body: { filter } });
  return mapOutturn(Array.isArray(r) ? r : r.lines ?? []);
}

export async function liveForecastVersions(refs: OrgRefs): Promise<InsightsForecastVersion[]> {
  return productFetch<InsightsForecastVersion[]>("insights", "/api/forecasting", { query: { client: refs.insightsClientId } });
}
