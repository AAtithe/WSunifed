import "server-only";
import type { CurrentUser } from "../auth";
import { ConnectorError, isConfigured } from "../connectors/http";
import { liveEngagement } from "../connectors/wsop";
import { orgSpec } from "../orgs";
import { decisionsFor } from "../portal";
import { AS_AT } from "../portal/demo";
import type { Source } from "../portal/types";
import { store } from "../store";
import { buildEngagement, type Engagement } from "./engagement-data";
import type { Feature } from "./types";
import { daysUntil, TODAY } from "@/lib/format";

export interface Rating { key: string; score: number; comment: string; by: string; byEmail: string | null; at: string }
export interface EngagementView { source: Source; e: Engagement; ratings: Rating[]; letterSigned: { by: string; at: string } | null }

// Ratings: the latest a person gave for each pack, newest first, with the history before WS One.
export async function ratingsFor(orgId: string, e: Engagement): Promise<Rating[]> {
  const seen = new Set<string>(), out: Rating[] = [];
  for (const ev of await store().events<{ score: number; comment: string }>({ orgId, kinds: ["rating"], limit: 500 })) {
    const k = ev.key + "|" + (ev.actor?.email ?? "");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ key: ev.key, score: ev.data.score, comment: ev.data.comment, by: ev.actor?.name ?? "", byEmail: ev.actor?.email ?? null, at: ev.at });
  }
  return [...out, ...e.history.map((h) => ({ ...h, byEmail: null }))];
}

export async function loadEngagement(user: CurrentUser): Promise<EngagementView> {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group");
  let e = buildEngagement(spec);
  let source: Source = { product: "wsop", live: false, asAt: AS_AT };
  if (isConfigured("wsop")) {
    const asAt = new Date().toISOString();
    try { e = { ...e, ...(await liveEngagement(spec.refs)), history: [] }; source = { product: "wsop", live: true, asAt }; }
    catch (err) { e = { ...e, services: [], invoices: [], letter: null, history: [] }; source = { product: "wsop", live: true, asAt, error: err instanceof ConnectorError ? err.message : "Could not be read." }; }
  }
  const d = e.letter ? (await decisionsFor(user.orgId)).get("engagement:" + e.letter.id) : undefined;
  return { source, e, ratings: await ratingsFor(user.orgId, e), letterSigned: d || e.letter?.status === "signed" ? { by: d?.by ?? "", at: d?.at ?? "" } : null };
}

// The pack this person has yet to rate: the latest one only, so it never becomes a chore.
export async function packToRate(user: CurrentUser) {
  const spec = orgSpec(user.orgId);
  if (!spec || !user.caps.has("engagement") || user.side === "WS") return null;
  const e = buildEngagement(spec), latest = e.packs[0];
  const mine = (await store().events({ orgId: user.orgId, kinds: ["rating"], key: latest.key, limit: 50 })).some((x) => x.actor?.email === user.email);
  return mine ? null : latest;
}

export const feature: Feature = {
  key: "engagement",
  async actions(user) {
    const spec = orgSpec(user.orgId);
    if (!spec || !user.caps.has("engagement") || user.side === "WS") return [];
    const out = [];
    const l = buildEngagement(spec).letter;
    if (l && user.caps.has("people.manage") && !(await decisionsFor(user.orgId)).get("engagement:" + l.id))
      out.push({ id: "engagement:" + l.id, product: "wsop" as const, title: `Sign your ${l.title.toLowerCase()}`, detail: `From ${l.effectiveFrom.slice(0, 4)}: ${l.changes.length} changes to read first`, amount: null, due: l.signBy, href: "/engagement#letter", urgency: daysUntil(l.signBy, TODAY) <= 21 ? ("soon" as const) : ("later" as const) });
    const pack = await packToRate(user);
    if (pack) out.push({ id: "rate:" + pack.key, product: "wsop" as const, title: `How was the ${pack.title.toLowerCase()}?`, detail: "One tap. Your client director sees every rating.", amount: null, due: null, href: "/engagement#rate", urgency: "later" as const });
    return out;
  },
  async badge(user) {
    return (await feature.actions!(user, null as never)).length;
  },
  async jumps(user) {
    if (!user.caps.has("engagement")) return [];
    return [{ label: "What we do for you, and what it costs", href: "/engagement", group: "Your engagement" }, { label: "Invoices from Williams, Stanley & Co", href: "/engagement#invoices", group: "Your engagement" }];
  },
  decisions: {
    engagement: {
      cap: "people.manage", product: "wsop",
      async check(user, _p, id, decided) {
        const spec = orgSpec(user.orgId);
        const l = spec ? buildEngagement(spec).letter : null;
        if (!l || l.id !== id) return "That letter is not one of yours.";
        if (decided.get("engagement:" + id)) return "That letter has already been signed.";
        return null;
      },
    },
  },
};
