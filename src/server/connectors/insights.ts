import "server-only";
import type { OrgRefs } from "../orgs";
import type { Performance } from "../portal/types";
import { productFetch, toPence } from "./http";

// WS Insights (WilliamsStanleyCo/ws-insights-frontend src/app/api/finance-pack). Its
// finance-pack routes accept an MCP OAuth bearer token (src/lib/mcp-auth.ts) as well as a
// session, so WS One reads as the client with the same page permissions. Every POST takes
// {filter:{client,organization,sites,year,period,week}}. KPIs come back as "x.x%" strings.

export interface InsightsKpis { kpiMetrics: { labour: { actual: string }; gp: { actual: string } }; bySite?: { site_id: string; site_name: string; turnover: number | string; budget: number | string }[] }

export const pctOf = (s: string | number) => Number(String(s).replace("%", ""));

export function mapSites(k: InsightsKpis): Performance["sites"] {
  return (k.bySite ?? []).map((s) => ({ siteId: String(s.site_id), sales: toPence(s.turnover), budget: toPence(s.budget), lastYear: 0, gpPct: pctOf(k.kpiMetrics.gp.actual), labourPct: pctOf(k.kpiMetrics.labour.actual), primeCostPct: 0, covers: 0, spendPerHead: 0 }));
}

export async function livePerformance(refs: OrgRefs, demoShape: Omit<Performance, "source">): Promise<Omit<Performance, "source">> {
  const filter = { client: refs.insightsClientId, organization: refs.insightsOrganisationIds, sites: [], year: 2026, week: 48 };
  const kpis = await productFetch<InsightsKpis>("insights", "/api/finance-pack/kpis", { method: "POST", body: { filter } });
  return { ...demoShape, sites: mapSites(kpis), pl: [], commentary: [], trend: [], bySite: {} };
}
