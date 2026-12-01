import "server-only";
import type { OrgRefs } from "../orgs";
import type { Books, Tax } from "../portal/types";
import { productFetch } from "./http";

// Signal (WilliamsStanleyCo/Signal api/). A client API key with ledger.read, per tenant.
// Money arrives in minor units already. Read: GET /api/lock, /api/close, /api/bank, /api/tax.
// Sign: POST /api/tax?action=submit (needs a person with the authenticator, so WS One
// hands the director to Signal's own screen until token exchange carries the second factor).

export interface SignalLock { entity: string; through: string | null; requests?: { id: string; status: string }[] }
// /api/bank carries accounts, connections and lines. A balance lives on a line (the
// running balance the bank sent), not on the account, so an account's balance is its
// newest line's. Signal adding a balance per account would make this one read.
export interface SignalBank {
  accounts?: { id: string; name: string; bank?: string }[];
  lines?: { account_id: string; date: string; balance?: number | null; line_key?: string }[];
}

export function mapBooks(lock: SignalLock, bank: SignalBank): Pick<Books, "lockedThrough" | "cash"> {
  return {
    lockedThrough: lock.through ?? "",
    cash: (bank.accounts ?? []).flatMap((a) => {
      const newest = (bank.lines ?? []).filter((l) => l.account_id === a.id && typeof l.balance === "number")
        .sort((x, y) => y.date.localeCompare(x.date))[0];
      // An account with no balanced line yet is left out rather than shown as nought.
      return newest ? [{ account: a.name, bank: a.bank ?? "", balance: Math.round(newest.balance!) }] : [];
    }),
  };
}

export async function liveBooks(refs: OrgRefs, demoShape: Omit<Books, "source">): Promise<Omit<Books, "source">> {
  const [lock, bank] = await Promise.all([
    productFetch<SignalLock>("signal", "/api/lock", { query: { entity: refs.signalEntity } }),
    productFetch<SignalBank>("signal", "/api/bank", { query: { entity: refs.signalEntity } }),
  ]);
  // Close steps, debtors and queries arrive with /api/close and /api/workpapers once mapped;
  // until then those parts show empty rather than invented.
  return { ...demoShape, ...mapBooks(lock, bank), close: { ...demoShape.close, steps: [] }, debtors: [], queries: [], cashTrend: [] };
}

export interface SignalVatReturn { period: string; due: string; boxes: Record<string, number>; status: string; id: string }

export function mapVat(v: SignalVatReturn): Tax["vat"] {
  const L = ["VAT due on sales", "VAT due on EU acquisitions", "Total VAT due", "VAT reclaimed on purchases", "Net VAT to pay", "Total sales, ex VAT", "Total purchases, ex VAT", "Supplies to EU, ex VAT", "Acquisitions from EU, ex VAT"];
  return { id: v.id, period: v.period, due: v.due, state: v.status === "submitted" ? "filed" : "ready_to_sign", boxes: L.map((label, i) => ({ box: i + 1, label, value: v.boxes[`box${i + 1}`] ?? 0 })) };
}

export async function liveTax(refs: OrgRefs, demoShape: Omit<Tax, "source">): Promise<Omit<Tax, "source">> {
  const t = await productFetch<{ returns: SignalVatReturn[] }>("signal", "/api/tax", { query: { entity: refs.signalEntity } });
  const open = t.returns.find((r) => r.status !== "submitted") ?? t.returns[0];
  return { ...demoShape, vat: open ? mapVat(open) : demoShape.vat, deadlines: [] };
}
