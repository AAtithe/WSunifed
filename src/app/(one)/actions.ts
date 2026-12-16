"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser, refuseDecision, chooseOrg } from "@/server/auth";
import type { Capability } from "@/server/directory";
import { decisionsFor, getPortal, recordDecision } from "@/server/portal";
import { isLive } from "@/server/portal/products";
import type { ProductKey } from "@/server/portal/types";
import { decisionKind } from "@/server/features/registry";
import { decideBillLive } from "@/server/connectors/autoap";
import { sendPayRunDecision } from "@/server/connectors/teampay";
import { ConnectorError } from "@/server/connectors/http";
import { sendDirectorApproval } from "@/server/connectors/statutory";
import { sendBoardPackApproval } from "@/server/connectors/boardpack";
import { orgSpec } from "@/server/orgs";

type Decision = "approved" | "rejected" | "on_hold" | "signed" | "answered";

// The core areas' decisions. Features add theirs through the registry (decisionKind).
const CORE: Record<string, { cap: Capability; product: ProductKey }> = {
  bill: { cap: "bills.approve", product: "autoap" },
  payrun: { cap: "payroll.approve", product: "teampay" },
  tronc: { cap: "payroll.approve", product: "teampay" },
  vat: { cap: "tax.sign", product: "signal" },
  query: { cap: "books.lock", product: "signal" },
};

// Every decision in WS One comes through here, and is checked here, on the server,
// whatever the page showed: the person's role, the authenticator where required, that the
// item exists for them and is still waiting. Then it goes to the product (when live) and
// into the append-only record.
export async function decide(target: string, decision: Decision, note?: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };
  const [kind, ...rest] = target.split(":");
  const id = rest.join(":");
  const feat = decisionKind(kind);
  const rule = CORE[kind] ?? feat;
  if (!rule || !id) return { ok: false, error: "That is not something WS One can decide." };
  const refusal = refuseDecision(user, rule.cap);
  if (refusal) return { ok: false, error: refusal };

  const p = await getPortal(user);
  const decided = await decisionsFor(user.orgId);
  if (kind === "bill") {
    const b = p.bills.items.find((x) => x.id === id);
    if (!b) return { ok: false, error: "That bill is not one of yours." };
    if (b.status !== "pending") return { ok: false, error: "That bill has already been decided." };
  }
  if (kind === "payrun" && !p.payroll.runs.some((r) => r.id === id && r.status === "pending")) return { ok: false, error: "That pay run is not waiting for approval." };
  if (kind === "tronc" && !p.payroll.tronc.some((t) => t.id === id && t.status === "draft")) return { ok: false, error: "That tronc distribution is not waiting for approval." };
  if (kind === "vat" && p.tax.vat.state !== "ready_to_sign") return { ok: false, error: "That VAT return has already been signed." };
  if (kind === "query" && !p.books.queries.some((q) => q.id === id)) return { ok: false, error: "That question has already been answered." };
  if (feat) {
    const why = await feat.check(user, p, id, decided);
    if (why) return { ok: false, error: why };
  }

  if (isLive(rule.product)) {
    try {
      if (kind === "bill") await decideBillLive(id, decision === "approved" ? "approved" : decision === "on_hold" ? "on_hold" : "declined", note);
      else if (kind === "payrun") {
        const run = p.payroll.runs.find((r) => r.id === id);
        if (!run?.approvalRequestId) return { ok: false, error: "TeamPay has not opened an approval for this pay run yet." };
        await sendPayRunDecision(run.approvalRequestId, decision === "approved" ? "approve" : "reject", note);
      } else if (kind === "accounts" || kind === "ct600") {
        // The figures' fingerprint travels with the approval, so Signal can refuse one
        // given over figures that have since moved.
        await sendDirectorApproval(orgSpec(user.orgId)!.refs, kind, (note ?? "").replace(/^figures:/, ""));
      } else if (kind === "boardpack") await sendBoardPackApproval(id);
      else return { ok: false, error: "This decision is made in the product itself until WS One can send it there. Use Open from this screen." };
    } catch (e) {
      return { ok: false, error: e instanceof ConnectorError ? `The product did not take it: ${e.message}` : "The product did not take it." };
    }
  }
  const state = decision === "signed" ? "filed" : decision;
  await recordDecision(user.orgId, `${kind}:${id}`, state, { email: user.email, name: user.name }, note);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function switchOrg(orgId: string): Promise<{ ok: boolean }> {
  const ok = await chooseOrg(orgId);
  if (ok) revalidatePath("/", "layout");
  return { ok };
}
