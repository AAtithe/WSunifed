"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth";
import type { Capability } from "@/server/directory";
import { getPortal, recordDecision } from "@/server/portal";
import { isLive } from "@/server/portal/products";

type Decision = "approved" | "rejected" | "on_hold" | "signed" | "answered";

// Which capability each kind of decision needs. Checked here, on the server, whatever the page showed.
const NEEDS: Record<string, Capability> = { bill: "bills.approve", payrun: "payroll.approve", tronc: "payroll.approve", vat: "tax.sign", query: "books.lock" };

export async function decide(target: string, decision: Decision): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };
  const [kind, id] = target.split(":");
  const cap = NEEDS[kind];
  if (!cap || !id) return { ok: false, error: "That is not something WS One can decide." };
  if (!user.caps.has(cap)) return { ok: false, error: "Your role cannot make this decision. Your owner can change roles in Settings." };
  if (user.side === "WS") return { ok: false, error: "Staff see the client's view here. Decisions are the client's to make." };

  const p = await getPortal(user);
  if (kind === "bill") {
    const b = p.bills.items.find((x) => x.id === id);
    if (!b) return { ok: false, error: "That bill is not one of yours." };
    if (b.status !== "pending") return { ok: false, error: "That bill has already been decided." };
  }
  if (kind === "payrun" && !p.payroll.runs.some((r) => r.id === id && r.status === "pending")) return { ok: false, error: "That pay run is not waiting for approval." };
  if (kind === "tronc" && !p.payroll.tronc.some((t) => t.id === id && t.status === "draft")) return { ok: false, error: "That tronc distribution is not waiting for approval." };
  if (kind === "vat" && p.tax.vat.state !== "ready_to_sign") return { ok: false, error: "That VAT return has already been signed." };

  const product = kind === "bill" ? "autoap" : kind === "payrun" || kind === "tronc" ? "teampay" : "signal";
  if (isLive(product)) {
    // The live call goes to the product's own approval endpoint, as the person:
    // Autonomous AP POST /api/v1/approvals/tasks/{id}/decision, TeamPay POST
    // /payslips/approval_requests/{id}/approve, Signal POST /api/tax?action=submit.
    return { ok: false, error: "This product is connected, but WS One does not yet send decisions to it. Open it from here to decide." };
  }
  const state = decision === "signed" ? "filed" : decision;
  recordDecision(`${kind}:${id}`, state, user.name);
  revalidatePath("/", "layout");
  return { ok: true };
}
