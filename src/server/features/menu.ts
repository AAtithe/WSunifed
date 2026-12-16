import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { ConnectorError } from "../connectors/http";
import { liveMenu } from "../connectors/dishiq";
import { MissingSiteRef, orgSpec, productSiteId, siteFromProduct } from "../orgs";
import { isLive } from "../portal/products";
import { AS_AT } from "../portal/demo";
import { buildMenu, engineer, type Menu } from "./menu-data";
import type { Feature } from "./types";

// Menu and margin for this person: the four weeks to yesterday, for their sites, one site
// when asked. Live from WS Insights' DishIQ when connected.
export const getMenu = cache(async (user: CurrentUser, site: string | null): Promise<Menu> => {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group");
  const ids = spec.sites.map((s) => s.id).filter((id) => !user.sites || user.sites.includes(id));
  const only = site && ids.includes(site) ? site : null;
  const demo = buildMenu(spec, ids, AS_AT, only);
  if (!isLive("insights")) return demo;
  const asAt = new Date().toISOString();
  try {
    const to = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), from = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
    const live = await liveMenu(spec.refs, (only ? [only] : ids).map((id) => productSiteId(spec, id, "insights")), from, to);
    const e = engineer(live.dishes);
    // Discounts come back under Insights' site ids; keep only the ones that are ours and in scope.
    const discounts = live.discounts.map((d) => ({ ...d, siteId: siteFromProduct(spec, "insights", d.siteId) ?? "" })).filter((d) => ids.includes(d.siteId));
    return { ...demo, ...e, discounts, sales: 0, source: { product: "insights", live: true, asAt } };
  } catch (err) {
    return { ...demo, dishes: [], discounts: [], source: { product: "insights", live: true, asAt, error: err instanceof ConnectorError || err instanceof MissingSiteRef ? err.message : "Could not be read." } };
  }
});

export const feature: Feature = {
  key: "menu",
  async jumps(user) {
    if (!user.caps.has("menu")) return [];
    const m = await getMenu(user, null);
    return m.dishes.map((d) => ({ label: d.name, href: "/menu#" + d.id, group: "Dish" }));
  },
};
