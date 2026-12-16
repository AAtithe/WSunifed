import "server-only";
import type { ProductKey } from "../portal/types";

// One way to call a product. Address and credential come from the environment
// (PRODUCTS in portal/products.ts names the variables). A product that is slow, down or
// refuses is a ConnectorError the screen shows as such: never a silent swap to demo figures.

export class ConnectorError extends Error {
  constructor(public product: ProductKey, public status: number | null, message: string) { super(message); }
}

const ENV: Record<ProductKey, { url: string; key: string; header: (k: string) => Record<string, string> }> = {
  insights: { url: "INSIGHTS_API_URL", key: "INSIGHTS_API_TOKEN", header: (k) => ({ Authorization: `Bearer ${k}` }) }, // MCP OAuth token (src/lib/mcp-auth.ts)
  teampay: { url: "TEAMPAY_API_URL", key: "TEAMPAY_API_TOKEN", header: (k) => ({ Authorization: `Bearer ${k}`, "X-Audit-Source": "WS-One" }) },
  autoap: { url: "AUTOAP_API_URL", key: "AUTOAP_API_TOKEN", header: (k) => ({ Authorization: `Bearer ${k}` }) }, // OAuth 2.1 access token
  signal: { url: "SIGNAL_API_URL", key: "SIGNAL_API_KEY", header: (k) => ({ Authorization: `Bearer ${k}`, "Signal-Api-Version": "2026-10-01" }) },
  wsop: { url: "WSOP_API_URL", key: "WSOP_API_TOKEN", header: (k) => ({ Authorization: `Bearer ${k}` }) },
};

export const productEnv = (p: ProductKey) => ENV[p];
export const isConfigured = (p: ProductKey) => Boolean(process.env[ENV[p].url] && process.env[ENV[p].key]);

export async function productFetch<T>(product: ProductKey, path: string, opts: { method?: "GET" | "POST"; query?: Record<string, string | number | undefined>; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const env = ENV[product];
  const base = process.env[env.url], key = process.env[env.key];
  if (!base || !key) throw new ConnectorError(product, null, "Not connected.");
  const url = new URL(path.replace(/^\//, ""), base.endsWith("/") ? base : base + "/");
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: { Accept: "application/json", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...env.header(key) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      cache: "no-store",
    });
  } catch (e) {
    throw new ConnectorError(product, null, e instanceof Error && e.name === "TimeoutError" ? "Did not answer in time." : "Could not be reached.");
  }
  if (res.status === 401 || res.status === 403) throw new ConnectorError(product, res.status, "Refused WS One's credential.");
  if (!res.ok) throw new ConnectorError(product, res.status, `Answered ${res.status}.`);
  return (await res.json()) as T;
}

// Products send money as decimal pounds (TeamPay, Autonomous AP) or minor units (Signal).
// Pounds become pence by string arithmetic, never by multiplying a float.
export function toPence(v: unknown): number {
  if (typeof v === "number" && Number.isInteger(v) && Math.abs(v) > 1e9) throw new Error("Amount looks like pence already");
  const s = String(v ?? "0").trim().replace(/[£,\s]/g, "");
  const m = s.match(/^(-?)(\d+)(?:\.(\d{1,2})\d*)?$/);
  if (!m) throw new Error(`Not an amount: ${s}`);
  const pence = Number(m[2]) * 100 + Number((m[3] ?? "0").padEnd(2, "0"));
  return m[1] ? -pence : pence;
}
