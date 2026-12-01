import "server-only";
import { liveBoardPack } from "../connectors/boardpack";
import { ConnectorError } from "../connectors/http";
import type { OrgSpec } from "../orgs";
import { isLive } from "../portal/products";
import type { Portal, Source } from "../portal/types";
import { store } from "../store";

// The quarter's board pack as WS Insights builds it (core_board_pack, src/lib/board-pack-*.ts):
// summary, profit and loss against budget, cash, KPIs by site, risks. The board reads it,
// comments section by section, and approves it. Money is integer pence.

export const SECTIONS = [
  { key: "summary", title: "Summary" },
  { key: "pl", title: "Profit and loss against budget" },
  { key: "cash", title: "Cash" },
  { key: "kpis", title: "KPIs by site" },
  { key: "risks", title: "Risks and what is being done" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];

export interface PackLine { line: string; actual: number; budget: number; kind: "income" | "cost" | "total" }
export interface Risk { title: string; rating: "High" | "Medium" | "Low"; owner: string; action: string }
export interface Comment { id: number; section: string; text: string; by: string; at: string }

export interface BoardPack {
  id: string;
  source: Source;
  title: string;
  period: string;
  issued: string;
  meeting: string;
  preparedBy: string;
  summary: string[];
  pl: PackLine[];
  cash: { opening: number; closing: number; lowest: number; trend: { date: string; balance: number }[] };
  kpis: { siteId: string; name: string; sales: number; budget: number; gpPct: number; labourPct: number; spendPerHead: number }[];
  risks: Risk[];
  comments: Comment[];
  approval: { by: string; at: string } | null;
}

// Which quarter of the group's own year July to September 2026 is.
function quarterOf(o: OrgSpec) {
  const startMonth = (["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].indexOf(o.yearEnd.toLowerCase().split(/\s+/)[1]) + 1) % 12;
  const q = Math.floor(((6 - startMonth + 12) % 12) / 3) + 1; // July is month index 6
  return q;
}

export function demoPack(o: OrgSpec, p: Portal): Omit<BoardPack, "comments" | "approval"> {
  const q = quarterOf(o);
  const weeks = p.performance.trend;
  const sales = weeks.reduce((a, w) => a + w.sales, 0), budget = weeks.reduce((a, w) => a + w.budget, 0);
  const last = p.performance.pl.find((l) => l.line === "Turnover");
  const ra = last && last.actual ? (sales * 13) / 12 / last.actual : 0, rb = last && last.budget ? (budget * 13) / 12 / last.budget : 0;
  const pl: PackLine[] = p.performance.pl.map((l) => ({ line: l.line, actual: Math.round(l.actual * ra), budget: Math.round(l.budget * rb), kind: l.kind }));
  const trend = p.books.cashTrend;
  const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;
  const worst = [...p.performance.sites].sort((a, b) => b.labourPct - a.labourPct)[0];
  const ebitda = pl.find((l) => l.line === "EBITDA");
  const turnover = pl.find((l) => l.line === "Turnover");
  const newest = [...o.sites].sort((a, b) => b.opened.localeCompare(a.opened))[0];
  const flagged = p.bills.items.filter((b) => b.flags.some((f) => /bank details/i.test(f))).length;
  return {
    id: `q${q}-2026-${o.id}`,
    source: { product: "insights", live: false, asAt: "2026-11-30T07:00:00Z" },
    title: `Board pack, quarter ${q}`,
    period: "July to September 2026",
    issued: "2026-10-21",
    meeting: "2026-12-08",
    preparedBy: o.team[0].name,
    summary: turnover && ebitda ? [
      `Turnover for the quarter was ${pounds(turnover.actual)}, ${pct(turnover.actual, turnover.budget)} against budget.`,
      `EBITDA was ${pounds(ebitda.actual)} against a budget of ${pounds(ebitda.budget)}.`,
      worst ? `${name(worst.siteId)} carried the highest labour cost at ${worst.labourPct.toFixed(1)}% of sales; a revised rota is proposed for January.` : "",
      `Cash closed the quarter at ${pounds(trend.at(-1)?.balance ?? 0)}, with the lowest point ${pounds(Math.min(...trend.map((t) => t.balance)))}.`,
    ].filter(Boolean) : [],
    pl,
    cash: { opening: trend[0]?.balance ?? 0, closing: trend.at(-1)?.balance ?? 0, lowest: trend.length ? Math.min(...trend.map((t) => t.balance)) : 0, trend },
    kpis: p.performance.sites.map((s) => ({ siteId: s.siteId, name: name(s.siteId), sales: s.sales, budget: s.budget, gpPct: s.gpPct, labourPct: s.labourPct, spendPerHead: s.spendPerHead })),
    risks: [
      ...(worst && worst.labourPct > 29.5 ? [{ title: `Labour at ${name(worst.siteId)} above target`, rating: "High" as const, owner: o.team[0].name, action: "Three rota options modelled against December covers; one to be agreed before the January rota." }] : []),
      { title: `Dairy price rise from ${o.suppliers.dairy}`, rating: "Medium", owner: o.team[3].name, action: "Two alternative suppliers quoting within 2% of the old price; decision at this meeting." },
      { title: `${newest.name} still building to its sales budget`, rating: "Medium", owner: o.team[0].name, action: "Weekly tracking against the opening plan; marketing spend held until labour is on target." },
      { title: "Supplier bank detail changes", rating: flagged ? "Medium" : "Low", owner: o.team[0].name, action: `Every change confirmed by phone to a known number before payment${flagged ? `; ${flagged} confirmed this quarter` : ""}.` },
      { title: "Christmas trading on forecast", rating: "Low", owner: o.team[0].name, action: "Party bookings tracked weekly against last year; staffing set two weeks ahead." },
    ],
  };
}

const pounds = (p: number) => (p / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const pct = (a: number, b: number) => { const d = b ? ((a - b) / Math.abs(b)) * 100 : 0; return `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}%`; };

export async function loadPack(o: OrgSpec, p: Portal): Promise<BoardPack> {
  let pack = demoPack(o, p);
  if (isLive("insights")) {
    const asAt = new Date().toISOString();
    try {
      const live = await liveBoardPack(o.refs);
      pack = live
        ? { ...pack, id: String(live.id), source: { product: "insights", live: true, asAt }, title: `Board pack, period ${live.fiscal_period}`, summary: (live.snapshot?.sections ?? []).filter((s) => s.key === "summary").map((s) => s.text ?? ""), pl: [], kpis: [], risks: [] }
        : { ...pack, source: { product: "insights", live: true, asAt, error: "No board pack has been issued yet." }, summary: [], pl: [], kpis: [], risks: [] };
    } catch (e) {
      pack = { ...pack, source: { product: "insights", live: true, asAt, error: e instanceof ConnectorError ? e.message : "Could not be read." }, summary: [], pl: [], kpis: [], risks: [] };
    }
  }
  const prefix = `boardpack:${pack.id}:`;
  const comments = (await store().events<{ text: string; section: string }>({ orgId: o.id, kinds: ["comment"], limit: 500 }))
    .filter((e) => e.key.startsWith(prefix))
    .map((e) => ({ id: e.id, section: e.key.slice(prefix.length), text: e.data.text, by: e.actor?.name ?? "", at: e.at }))
    .reverse();
  const [dec] = await store().events<{ state: string }>({ orgId: o.id, kinds: ["decision"], key: `boardpack:${pack.id}`, limit: 1 });
  return { ...pack, comments, approval: dec && dec.data.state === "approved" ? { by: dec.actor?.name ?? "", at: dec.at } : null };
}
