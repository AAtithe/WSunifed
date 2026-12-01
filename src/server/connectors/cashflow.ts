import "server-only";
import type { OrgRefs } from "../orgs";
import type { CashLine } from "../features/cash-engine";
import { addDays, weekOf } from "../features/cash-engine";
import type { Feed } from "../features/alerts-engine";
import { productFetch, toPence } from "./http";

// What the cash forecast and the alerts read from the products when they are connected.
// docs/integration/cash-and-alerts.md lists the fields.

// Autonomous AP: GET /api/v1/insights/organisations/{org}/cash-outlook?weeks=13&as_of=
// (CashOutlookSchema, backend/app/core/services/insights_services/schemas.py). Decimal pounds.
export interface AutoApCashOutlook {
  organisation_id: string; as_of: string;
  overdue: string | number; overdue_count: number;
  undated: string | number; undated_count: number;
  usual_terms_days: number;
  weeks: { week_start: string; bills: string | number; bill_count: number; expected: string | number; expected_count: number; total: string | number }[];
  total: string | number;
}

// Bills in hand become dated lines (overdue and undated in week one, where they are owed
// now); in-hand plus expected becomes each week's expected supplier spend, which the engine
// nets against the bills so nothing is counted twice.
export function mapCashOutlook(o: AutoApCashOutlook, start: string, weeks: number): { billsDue: CashLine[]; expectedSupplierWeekly: number[] } {
  const billsDue: CashLine[] = [];
  const expectedSupplierWeekly = Array(weeks).fill(0) as number[];
  const overdue = toPence(o.overdue), undated = toPence(o.undated);
  if (overdue) billsDue.push({ category: "Supplier bills", label: `${o.overdue_count} overdue bill${o.overdue_count === 1 ? "" : "s"}`, amount: -overdue, date: start });
  if (undated) billsDue.push({ category: "Supplier bills", label: `${o.undated_count} bill${o.undated_count === 1 ? "" : "s"} with no due date`, amount: -undated, date: start });
  for (const w of o.weeks) {
    const i = weekOf(start, weeks, w.week_start);
    if (i < 0) continue;
    const bills = toPence(w.bills);
    if (bills) billsDue.push({ category: "Supplier bills", label: `${w.bill_count} bill${w.bill_count === 1 ? "" : "s"} in hand`, amount: -bills, date: w.week_start });
    expectedSupplierWeekly[i] += toPence(w.total);
  }
  expectedSupplierWeekly[0] += overdue + undated;
  return { billsDue, expectedSupplierWeekly };
}

export async function liveCashOutlook(refs: OrgRefs, start: string, weeks: number) {
  if (!refs.autoapOrganisationId) throw new Error("No Autonomous AP organisation for this group.");
  const o = await productFetch<AutoApCashOutlook>("autoap", `/api/v1/insights/organisations/${encodeURIComponent(refs.autoapOrganisationId)}/cash-outlook`, { query: { weeks, as_of: start } });
  return mapCashOutlook(o, start, weeks);
}

// Signal: GET /api/bank?entity= returns { accounts, connections, payouts, lines }. A
// connection carries institution, status and consent_expires; lib/feedschedule.js health()
// is the rule: expired, or a linked GoCardless consent ending within 14 days.
export interface SignalConnection { id: number | string; provider: string; institution: string | null; status: string; consent_expires: string | null }

export function mapFeeds(connections: SignalConnection[], today: string): Feed[] {
  return connections.map((c) => {
    const expires = c.consent_expires ? String(c.consent_expires).slice(0, 10) : null;
    const ended = c.status === "expired" || (expires !== null && expires < today);
    const soon = !ended && c.provider === "gocardless" && c.status === "linked" && expires !== null && expires <= addDays(today, 14);
    return { name: c.institution ?? `Bank feed ${c.id}`, bank: c.institution ?? c.provider, state: ended ? "expired" : soon ? "expiring" : "ok", expires };
  });
}

export async function liveFeeds(refs: OrgRefs, today: string): Promise<Feed[]> {
  const b = await productFetch<{ connections: SignalConnection[] }>("signal", "/api/bank", { query: { entity: refs.signalEntity } });
  return mapFeeds(b.connections ?? [], today);
}
