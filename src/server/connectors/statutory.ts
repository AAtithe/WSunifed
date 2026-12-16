import "server-only";
import type { OrgRefs } from "../orgs";
import { productFetch } from "./http";

// Signal's statutory accounts and CT600 (lib/statutory.js build(), /api/statutory) and the
// year-end document requests (lib/requests.js, W1 in /api/workpapers). Money is minor units.
// A director's approval is `client_approve` with the signed copy, which Signal requires the
// authenticator for: WS One sends it only once token exchange carries the second factor.

export interface SignalStatutory {
  fy: { start: string; end: string };
  accounts: { pl: Record<string, number>; bs: Record<string, number>; cmp?: { pl: Record<string, number>; bs: Record<string, number> } };
  checks: { key: string; title: string; state: "pass" | "warn" | "fail"; reviewedBy?: string }[];
  ct600: { profits: number; tax: number; payBy: string; fileBy: string };
  signatures: { what: "accounts" | "ct600"; by: string; at: string; figures: string }[];
}

export interface SignalRequestItem { key: string; title: string; state: "requested" | "received" | "accepted"; paper?: string }

export async function liveStatutory(refs: OrgRefs): Promise<SignalStatutory> {
  return productFetch<SignalStatutory>("signal", "/api/statutory", { query: { entity: refs.signalEntity } });
}

export async function liveYearEndRequests(refs: OrgRefs): Promise<SignalRequestItem[]> {
  const r = await productFetch<{ items: SignalRequestItem[] }>("signal", "/api/workpapers", { query: { entity: refs.signalEntity, view: "requests" } });
  return r.items;
}

export async function sendDirectorApproval(refs: OrgRefs, what: "accounts" | "ct600", figures: string) {
  return productFetch("signal", "/api/statutory", { method: "POST", query: { action: "client_approve", entity: refs.signalEntity }, body: { what, figures } });
}
