import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { liveFeeds } from "../connectors/cashflow";
import { orgSpec } from "../orgs";
import { isLive } from "../portal/products";
import type { Portal } from "../portal/types";
import { store } from "../store";
import { evaluate, type Alert, type Feed } from "./alerts-engine";
import { cashFor, loadThresholds } from "./cash";
import type { Feature } from "./types";
import { TODAY } from "@/lib/format";

// Demonstration bank feeds: one consent about to end at Harbour & Vine, one already ended
// at Northgate. Live, these are Signal's bank connections (connectors/cashflow.ts).
const DEMO_FEEDS: Record<string, Feed[]> = {
  hvg: [
    { name: "Main operating", bank: "Barclays", state: "ok", expires: "2027-03-02" },
    { name: "VAT reserve", bank: "Starling", state: "expiring", expires: "2026-12-06" },
  ],
  nti: [
    { name: "Main operating", bank: "Lloyds", state: "expired", expires: "2026-11-28" },
  ],
};

export interface AlertView extends Alert { acknowledged: { by: string; at: string } | null }

// Every alert for this person's group, trimmed to what their role sees: a site manager
// does not see group cash, bank feeds or tax dates.
export async function alertsFor(user: CurrentUser, p: Portal): Promise<{ alerts: AlertView[]; feedError: string | null }> {
  const t = await loadThresholds(user.orgId);
  const cash = user.caps.has("cash") ? await cashFor(user, p) : null;
  let feeds: Feed[] = [];
  let feedError: string | null = null;
  if (user.caps.has("books")) {
    const spec = orgSpec(user.orgId);
    if (spec && isLive("signal")) {
      try { feeds = await liveFeeds(spec.refs, TODAY); } catch { feedError = "Signal's bank feeds could not be read, so feed alerts are not shown."; }
    } else feeds = DEMO_FEEDS[user.orgId] ?? [];
  }
  const raw = evaluate(p, t, { today: TODAY, cash, feeds }).filter((a) =>
    a.id.startsWith("deadline:") ? user.caps.has("tax") : a.id.startsWith("feed:") ? user.caps.has("books") : a.id.startsWith("cash:") ? user.caps.has("cash") : true);

  // An acknowledgement holds only while the alert is the same: the latest per alert counts.
  const acks = new Map<string, { fingerprint: string; by: string; at: string }>();
  for (const e of await store().events<{ fingerprint: string }>({ orgId: user.orgId, kinds: ["alert.ack"], limit: 1000 }))
    if (!acks.has(e.key)) acks.set(e.key, { fingerprint: e.data.fingerprint, by: e.actor?.name ?? "", at: e.at });
  return {
    alerts: raw.map((a) => {
      const k = acks.get(a.id);
      return { ...a, acknowledged: k && k.fingerprint === a.fingerprint ? { by: k.by, at: k.at } : null };
    }),
    feedError,
  };
}

const openFor = cache(async (user: CurrentUser, p: Portal) => (await alertsFor(user, p)).alerts.filter((a) => !a.acknowledged));

export const feature: Feature = {
  key: "alerts",
  async badge(user, p) {
    return (await openFor(user, p)).length;
  },
  async jumps(user, p) {
    return (await openFor(user, p)).slice(0, 6).map((a) => ({ label: a.title, href: "/alerts#" + encodeURIComponent(a.id), group: "Alert" }));
  },
};
