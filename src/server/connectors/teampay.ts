import "server-only";
import type { OrgRefs } from "../orgs";
import type { PayRun, PayRunStatus, Payroll, Tronc } from "../portal/types";
import { productFetch, toPence } from "./http";

// TeamPay (WilliamsStanleyCo/teampay-frontend src/types/payroll.ts, packages/tronc/core/types.ts).
// Read: GET /payrolls/list, GET /payrolls/{id}, GET /payslips/approvals/status/{id},
//       GET /tronc/sites/{siteId}/distributions. Decide: POST /payslips/approval_requests/{arId}/{approve|reject}.

export interface TeamPayPayroll {
  payroll_id: string | number; pay_period_name: string; pay_start_date: string; pay_end_date: string; effective_date: string;
  employee_count: number; total_amount: string | number; total_gross_salary: string | number; total_tax_deduction: string | number;
  total_pension_deduction: string | number; total_ni_deduction?: string | number; total_employer_cost?: string | number;
  status?: string; frequency?: string; approval_request_id?: string; approve_by?: string | null;
}

const STATUS: Record<string, PayRunStatus> = { draft: "draft", pending: "pending", approved: "approved", rejected: "rejected", scheduled: "scheduled", paid: "paid" };

export function mapPayRun(r: TeamPayPayroll): PayRun {
  const gross = toPence(r.total_gross_salary), tax = toPence(r.total_tax_deduction), pension = toPence(r.total_pension_deduction);
  const net = toPence(r.total_amount);
  // TeamPay's list carries no NI total on older payrolls; what is left between gross and net is NI.
  const ni = r.total_ni_deduction !== undefined ? toPence(r.total_ni_deduction) : gross - tax - pension - net;
  return {
    id: String(r.payroll_id), label: r.pay_period_name, frequency: /month/i.test(r.frequency ?? r.pay_period_name) ? "Monthly" : "Weekly",
    periodStart: r.pay_start_date.slice(0, 10), periodEnd: r.pay_end_date.slice(0, 10), payDate: r.effective_date.slice(0, 10),
    approveBy: r.approve_by ?? null, status: STATUS[(r.status ?? "draft").toLowerCase()] ?? "draft", employees: r.employee_count,
    gross, tax, ni, pension, net, employerCost: r.total_employer_cost !== undefined ? toPence(r.total_employer_cost) : gross, changes: [], approvalRequestId: r.approval_request_id,
  };
}

export interface TeamPayTronc { id: string | number; periodLabel: string; status: "draft" | "approved" | "exported"; totalPot: string | number; totalPoints: number; perPointValue: string | number; lines?: unknown[] }

export function mapTronc(t: TeamPayTronc): Tronc {
  return { id: String(t.id), period: t.periodLabel, status: t.status, pot: toPence(t.totalPot), points: t.totalPoints, perPoint: toPence(t.perPointValue), members: t.lines?.length ?? 0 };
}

export async function livePayroll(refs: OrgRefs, siteIds: string[]): Promise<Omit<Payroll, "source">> {
  const runs: PayRun[] = [];
  for (const employer of refs.teampayEmployerIds ?? []) {
    const list = await productFetch<{ items?: TeamPayPayroll[] } | TeamPayPayroll[]>("teampay", "/payrolls/list", { query: { employer_id: employer } });
    runs.push(...(Array.isArray(list) ? list : list.items ?? []).map(mapPayRun));
  }
  const tronc: Tronc[] = [];
  for (const site of siteIds) {
    const d = await productFetch<TeamPayTronc[]>("teampay", `/tronc/sites/${encodeURIComponent(site)}/distributions`);
    tronc.push(...d.map(mapTronc));
  }
  return { runs: runs.sort((a, b) => b.payDate.localeCompare(a.payDate)).slice(0, 8), tronc, headcount: [], leaveRequests: [] };
}

export async function sendPayRunDecision(approvalRequestId: string, decision: "approve" | "reject", comment?: string) {
  return productFetch("teampay", `/payslips/approval_requests/${encodeURIComponent(approvalRequestId)}/${decision}`, { method: "POST", body: comment ? { comment } : {} });
}
