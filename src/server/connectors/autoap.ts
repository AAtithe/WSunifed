import "server-only";
import type { OrgRefs } from "../orgs";
import type { Bill, BillStatus, Bills } from "../portal/types";
import { ConnectorError, productFetch, toPence } from "./http";

// Autonomous AP (WilliamsStanleyCo/auto-ap backend/app/api/v1). WS One signs in as an
// operator-audience OAuth client: bills, approvals and reports, never the accountants' screens.
// Read: GET /api/v1/invoices, GET /api/v1/approvals/my-tasks, GET /api/v1/organisations/{org}/dashboard.
// Decide: POST /api/v1/approvals/tasks/{id}/decision.

export interface AutoApInvoice {
  id: string; invoice_number: string; supplier_name: string | null; date: string; due_date: string | null;
  subtotal: string | number; tax_vat: string | number; total_amount: string | number; status: string;
  bank_matches_supplier?: boolean | null; metadata?: { site_id?: string; category?: string; flags?: string[]; approval_level?: string } | null;
}

const STATUS: Record<string, BillStatus> = { pending: "pending", approved: "approved", rejected: "rejected", posted: "posted", posting: "approved", post_failed: "approved", processing: "pending" };

export function mapBill(i: AutoApInvoice): Bill {
  const flags = [...(i.metadata?.flags ?? [])];
  if (i.bank_matches_supplier === false) flags.push("Bank details differ from the supplier's record");
  return {
    id: i.id, supplier: i.supplier_name ?? "Supplier not yet known", number: i.invoice_number, siteId: i.metadata?.site_id ?? "",
    category: i.metadata?.category ?? "Uncoded", date: i.date.slice(0, 10), due: (i.due_date ?? i.date).slice(0, 10),
    net: toPence(i.subtotal), vat: toPence(i.tax_vat), total: toPence(i.total_amount),
    status: STATUS[i.status] ?? "pending", flags, level: i.metadata?.approval_level ?? "",
  };
}

export async function liveBills(refs: OrgRefs): Promise<Omit<Bills, "source">> {
  const org = refs.autoapOrganisationId;
  const page = await productFetch<{ items: AutoApInvoice[] }>("autoap", "/api/v1/invoices", { query: { organisation_id: org, limit: 100, order_by: "-date" } });
  const items = page.items.map(mapBill);
  const pending = items.filter((b) => b.status === "pending");
  return {
    items, nextPaymentRun: { date: "", bills: pending.length, total: pending.reduce((a, b) => a + b.total, 0) },
    capturedThisWeek: items.length, autoApproved: 0, medianHoursToApprove: 0, topSuppliers: [],
  };
}

export async function sendBillDecision(taskId: string, decision: "approved" | "declined" | "on_hold", note?: string) {
  return productFetch("autoap", `/api/v1/approvals/tasks/${encodeURIComponent(taskId)}/decision`, { method: "POST", body: { decision, note } });
}

// A bill's approval is a task in Autonomous AP; WS One knows the bill. Find this person's
// open task on it, then answer it through the desk's own decision route.
export async function decideBillLive(invoiceId: string, decision: "approved" | "declined" | "on_hold", note?: string) {
  const tasks = await productFetch<{ items: { id: string; invoice_id: string; state: string }[] }>("autoap", "/api/v1/approvals/my-tasks");
  const task = tasks.items.find((t) => t.invoice_id === invoiceId && t.state === "pending");
  if (!task) throw new ConnectorError("autoap", 404, "No approval waiting on you for that bill.");
  return sendBillDecision(task.id, decision, note);
}
