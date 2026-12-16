import "server-only";
import type { CurrentUser } from "../auth";
import { ConnectorError, isConfigured } from "../connectors/http";
import { liveOutturn, type OutturnLine } from "../connectors/forecasting";
import { orgSpec } from "../orgs";
import type { Source } from "../portal/types";
import { AS_AT } from "../portal/demo";
import { buildBudgets, SCENARIOS, type Budgets, type ScenarioKey } from "./budgets-data";
import type { Feature } from "./types";

export interface BudgetsView { source: Source; demo: Budgets | null; live: OutturnLine[] | null }

// Demonstration figures until WS Insights is connected; then its outturn, as Insights
// works it out (never recomputed here), and nothing invented if the read fails.
export async function loadBudgets(user: CurrentUser, scenario: ScenarioKey = "base"): Promise<BudgetsView> {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group");
  if (!isConfigured("insights")) return { source: { product: "insights", live: false, asAt: AS_AT }, demo: buildBudgets(spec, scenario), live: null };
  const asAt = new Date().toISOString();
  try {
    return { source: { product: "insights", live: true, asAt }, demo: null, live: await liveOutturn(spec.refs, Number(buildBudgets(spec).fyEnd.slice(0, 4))) };
  } catch (e) {
    return { source: { product: "insights", live: true, asAt, error: e instanceof ConnectorError ? e.message : "Could not be read." }, demo: null, live: [] };
  }
}

export const isScenario = (s: unknown): s is ScenarioKey => SCENARIOS.some((x) => x.key === s);

export const feature: Feature = {
  key: "budgets",
  async jumps(user) {
    if (!user.caps.has("budgets")) return [];
    return [
      { label: "Outturn against budget", href: "/budgets", group: "Budgets" },
      ...SCENARIOS.map((s) => ({ label: `${s.label} case for the rest of the year`, href: `/budgets?scenario=${s.key}`, group: "Budgets" })),
    ];
  },
};
