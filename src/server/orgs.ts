import "server-only";

// The groups WS One serves, and who each one is in every product. The refs are what a
// live connector sends: TeamPay's employer, Autonomous AP's organisation, Signal's
// tenant and entity, WS Insights' client and organisations, WSOP's client record.
// Demonstration groups carry made-up refs; a real group's come from WSOP's client
// record when it is connected (docs/integration.md).

export type SiteProduct = "insights" | "teampay" | "autoap" | "signal";
// refs: the site's own id in each product (WS Insights core_site id, TeamPay site, Autonomous
// AP site, Signal site code). WS One's ids are its own and mean nothing to the products.
export interface SiteSpec { id: string; name: string; area: string; opened: string; base: number; gp: number; lab: number; covers: number; refs?: Partial<Record<SiteProduct, string>> }

export interface OrgRefs {
  wsopClientId?: string;
  teampayEmployerIds?: string[];
  autoapOrganisationId?: string;
  signalTenant?: string;
  signalEntity?: string;
  insightsClientId?: string;
  insightsOrganisationIds?: string[];
}

export interface OrgSpec {
  id: string;
  name: string;
  kind: string; // how the group trades, for benchmarks and copy
  yearEnd: string;
  vatQuarter: string;
  sites: SiteSpec[];
  team: { name: string; role: string; email: string; initials: string }[];
  suppliers: { food: string[]; drink: string; repairs: string; utilities: string; laundry: string; coffee: string; dairy: string };
  refs: OrgRefs;
  demo: boolean;
}

const WS_TEAM = {
  bennett: { name: "Sophie Bennett", role: "Client director", email: "s.bennett@williamsstanley.co", initials: "SB" },
  cole: { name: "James Cole", role: "Payroll lead", email: "j.cole@williamsstanley.co", initials: "JC" },
  haddad: { name: "Amira Haddad", role: "Tax manager", email: "a.haddad@williamsstanley.co", initials: "AH" },
  grant: { name: "Leo Grant", role: "Management accountant", email: "l.grant@williamsstanley.co", initials: "LG" },
  osei: { name: "Kwame Osei", role: "Client director", email: "k.osei@williamsstanley.co", initials: "KO" },
  reid: { name: "Hannah Reid", role: "Management accountant", email: "h.reid@williamsstanley.co", initials: "HR" },
};

export const ORGS: OrgSpec[] = [
  {
    id: "hvg", name: "Harbour & Vine Group", kind: "Restaurants, 3 to 6 sites", yearEnd: "31 March", vatQuarter: "Aug to Oct", demo: true,
    sites: [
      { id: "sho", name: "Shoreditch", area: "London", opened: "2019-04-12", base: 5_420_000, gp: 71.8, lab: 28.9, covers: 1950 },
      { id: "bor", name: "Borough", area: "London", opened: "2021-09-03", base: 4_610_000, gp: 70.4, lab: 30.6, covers: 1580 },
      { id: "bri", name: "Brighton", area: "Sussex", opened: "2022-06-17", base: 4_180_000, gp: 72.1, lab: 29.2, covers: 1470 },
      { id: "bat", name: "Bath", area: "Somerset", opened: "2025-03-21", base: 3_340_000, gp: 69.6, lab: 31.8, covers: 1130 },
    ],
    team: [WS_TEAM.bennett, WS_TEAM.cole, WS_TEAM.haddad, WS_TEAM.grant],
    suppliers: { food: ["Coastline Fish Co", "Greenmarket Produce"], drink: "Cellar & Vine Wines", repairs: "Kitchen Kit Repairs", utilities: "Brightwater Utilities", laundry: "Linen Line Laundry", coffee: "Copperpot Coffee Roasters", dairy: "Northfield Dairy" },
    refs: { wsopClientId: "demo-hvg", teampayEmployerIds: ["demo-hvg-1"], autoapOrganisationId: "demo-hvg", signalTenant: "HARBOUR", signalEntity: "HBR", insightsClientId: "demo-hvg", insightsOrganisationIds: ["demo-hvg-ltd"] },
  },
  {
    id: "nti", name: "Northgate Inns", kind: "Pubs, 3 to 6 sites", yearEnd: "31 December", vatQuarter: "Sept to Nov", demo: true,
    sites: [
      { id: "hgt", name: "The Crown, Harrogate", area: "Yorkshire", opened: "2016-05-02", base: 3_210_000, gp: 67.9, lab: 26.8, covers: 1240 },
      { id: "ykm", name: "The Swan, York", area: "Yorkshire", opened: "2018-11-16", base: 3_640_000, gp: 68.6, lab: 27.4, covers: 1390 },
      { id: "ilk", name: "The Hare, Ilkley", area: "Yorkshire", opened: "2021-03-29", base: 2_480_000, gp: 66.2, lab: 29.9, covers: 960 },
      { id: "dur", name: "The Lamb, Durham", area: "County Durham", opened: "2024-08-09", base: 2_150_000, gp: 65.4, lab: 31.2, covers: 820 },
      { id: "nwc", name: "The Quayside, Newcastle", area: "Tyne and Wear", opened: "2025-10-24", base: 2_860_000, gp: 67.1, lab: 33.4, covers: 1080 },
    ],
    team: [WS_TEAM.osei, WS_TEAM.cole, WS_TEAM.haddad, WS_TEAM.reid],
    suppliers: { food: ["Dales Butchers", "Moorland Fresh"], drink: "Northern Cask Brewers", repairs: "Cellar Line Services", utilities: "Pennine Power", laundry: "Fellside Linen", coffee: "Bean Street Roasters", dairy: "Wensleydale Creamery" },
    refs: { wsopClientId: "demo-nti", teampayEmployerIds: ["demo-nti-1"], autoapOrganisationId: "demo-nti", signalTenant: "NORTHGATE", signalEntity: "NGI", insightsClientId: "demo-nti", insightsOrganisationIds: ["demo-nti-ltd"] },
  },
];

export const orgSpec = (id: string) => ORGS.find((o) => o.id === id) ?? null;

export class MissingSiteRef extends Error {}

// A site's id in a product, for a live read. A site with none is a set-up gap to say out
// loud (the area shows it), never a reason to send WS One's own id and read the wrong site.
export function productSiteId(o: OrgSpec, siteId: string, product: SiteProduct): string {
  const ref = o.sites.find((s) => s.id === siteId)?.refs?.[product];
  if (!ref) throw new MissingSiteRef(`${o.sites.find((s) => s.id === siteId)?.name ?? siteId} has no ${product} site id in WS One yet.`);
  return ref;
}

// The other way: which of our sites a product's site id is. Null for a site we do not know.
export const siteFromProduct = (o: OrgSpec, product: SiteProduct, external: string) => o.sites.find((s) => s.refs?.[product] === String(external))?.id ?? null;
