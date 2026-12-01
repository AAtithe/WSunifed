import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { ConnectorError } from "../connectors/http";
import { liveDailyBySite } from "../connectors/dailydish";
import { MissingSiteRef, orgSpec, productSiteId } from "../orgs";
import { isLive } from "../portal/products";
import { AS_AT } from "../portal/demo";
import { buildPulse, PULSE_DAYS, type Pulse } from "./pulse-data";
import type { Feature } from "./types";

// The daily pulse for this person: their group, trimmed to their sites. Live from WS
// Insights' Daily Dish when connected; reviews and mystery diner scores come from Insights'
// Google reviews and HGEM screens, which are mapped next (docs/integration/pulse-menu-benchmarks.md),
// so live they show as not yet read rather than invented.
export const getPulse = cache(async (user: CurrentUser): Promise<Pulse> => {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group");
  const demo = buildPulse(spec, AS_AT);
  const inScope = (id: string) => !user.sites || user.sites.includes(id);
  demo.sites = demo.sites.filter((s) => inScope(s.siteId));
  if (!isLive("insights")) return demo;
  const asAt = new Date().toISOString();
  try {
    const sites = await Promise.all(demo.sites.map(async (s) => ({ ...s, days: await liveDailyBySite(spec.refs, productSiteId(spec, s.siteId, "insights"), PULSE_DAYS[0], PULSE_DAYS[6]), reviews: null, mysteryDiner: null })));
    return { ...demo, sites, source: { product: "insights", live: true, asAt } };
  } catch (e) {
    return { ...demo, sites: [], source: { product: "insights", live: true, asAt, error: e instanceof ConnectorError || e instanceof MissingSiteRef ? e.message : "Could not be read." } };
  }
});

export const feature: Feature = {
  key: "pulse",
  async jumps(user) {
    if (!user.caps.has("pulse")) return [];
    const p = await getPulse(user);
    return p.sites.map((s) => ({ label: `${s.name} yesterday`, href: "/pulse#" + s.siteId, group: "Daily pulse" }));
  },
};
