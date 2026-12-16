import "server-only";
import type { ProductKey } from "./types";

// The products WS One unifies, where each lives, and how WS One reaches it.
// A product is live once its address and credential are set; until then its
// screens show demonstration figures and say so.
//
// How each one is reached (from each product's own code):
//   WS Insights   POST /api/finance-pack/{weekly,kpis,site}   bearer: MCP OAuth token (src/lib/mcp-auth.ts)
//   TeamPay       GET  /payrolls/list, /payrolls/{id}, /payslips/approvals/status/{id}   bearer JWT
//   Autonomous AP GET  /api/v1/invoices, /api/v1/approvals/my-tasks; POST /approvals/tasks/{id}/decision
//   Signal        GET  /api/lock, /api/close, /api/bank, /api/tax   API key, ledger.read
//   WSOP          sign-on for staff (Ed25519 statements), client record and documents

export interface Product {
  key: ProductKey;
  name: string;
  does: string;
  urlEnv: string;
  keyEnv: string;
  openUrl: string;
}

export const PRODUCTS: Record<ProductKey, Product> = {
  insights: { key: "insights", name: "WS Insights", does: "Weekly flash, management accounts, KPIs and board packs", urlEnv: "INSIGHTS_API_URL", keyEnv: "INSIGHTS_API_TOKEN", openUrl: process.env.INSIGHTS_APP_URL ?? "https://insights.williamsstanley.co" },
  teampay: { key: "teampay", name: "TeamPay", does: "Payroll, payslips, holiday and tronc", urlEnv: "TEAMPAY_API_URL", keyEnv: "TEAMPAY_API_TOKEN", openUrl: process.env.TEAMPAY_APP_URL ?? "https://app.teampay.co.uk" },
  autoap: { key: "autoap", name: "Autonomous AP", does: "Supplier bills captured, coded and approved", urlEnv: "AUTOAP_API_URL", keyEnv: "AUTOAP_API_TOKEN", openUrl: process.env.AUTOAP_APP_URL ?? "https://ap.williamsstanley.co" },
  signal: { key: "signal", name: "Signal", does: "The ledger: the close, bank, VAT and the lock", urlEnv: "SIGNAL_API_URL", keyEnv: "SIGNAL_API_KEY", openUrl: process.env.SIGNAL_APP_URL ?? "https://signal.williamsstanley.co" },
  wsop: { key: "wsop", name: "WSOP", does: "Your engagement, documents and the team serving you", urlEnv: "WSOP_API_URL", keyEnv: "WSOP_API_TOKEN", openUrl: process.env.WSOP_URL ?? "https://operations.williamsstanley.co" },
};

export const isLive = (k: ProductKey) => Boolean(process.env[PRODUCTS[k].urlEnv] && process.env[PRODUCTS[k].keyEnv]);
