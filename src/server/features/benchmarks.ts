import "server-only";
import type { CurrentUser } from "../auth";
import { orgSpec } from "../orgs";
import { AS_AT } from "../portal/demo";
import type { Portal } from "../portal/types";
import { store } from "../store";
import { compare, ownFigures, peersFor, type Benchmarks } from "./benchmarks-data";
import type { Feature } from "./types";

// Consent is the owner's, recorded as an append-only event (kind "consent", key
// "benchmarks"); the latest one stands, so withdrawing is a new event, never an edit.
export interface Consent { given: boolean; by: string; at: string }

export async function benchmarkConsent(orgId: string): Promise<Consent | null> {
  const [e] = await store().events<{ given: boolean }>({ orgId, kinds: ["consent"], key: "benchmarks", limit: 1 });
  return e ? { given: Boolean(e.data.given), by: e.actor?.name ?? "", at: e.at } : null;
}

// Demonstration peers are drawn from the firm's client base by kind; live, the peer set is
// the consenting clients' own weekly figures, read the same way as this group's
// (docs/integration/pulse-menu-benchmarks.md).
export async function getBenchmarks(user: CurrentUser, p: Portal): Promise<Benchmarks | null> {
  const spec = orgSpec(user.orgId);
  const own = ownFigures(p);
  if (!spec || !own) return null;
  return compare(spec.kind, own, peersFor(spec.kind), { product: "insights", live: false, asAt: AS_AT });
}

export const feature: Feature = {
  key: "benchmarks",
  async actions(user) {
    if (!user.caps.has("people.manage") || user.side === "WS") return [];
    if (await benchmarkConsent(user.orgId)) return [];
    return [{ id: "benchmarks-consent", product: "wsop", title: "Decide on peer benchmarking", detail: "See how you compare with similar groups, anonymously", amount: null, due: null, href: "/benchmarks", urgency: "later" }];
  },
};
