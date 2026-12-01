import type { OrgSpec } from "../orgs";

// The financial year's budget against what has happened and what is forecast, for one
// group. Pure and deterministic: the page, the tests and the live mapping all go through
// these shapes. Money is integer pence. A month is actual once its books are locked
// (through 31 Oct 2026 in the demonstration); every later month is forecast.

export const LOCKED_THROUGH = "2026-10-31";

export type LineKey = "turnover" | "cos" | "gp" | "labour" | "control" | "noncontrol" | "ebitda";
export const LINES: { key: LineKey; label: string; kind: "income" | "cost" | "total" }[] = [
  { key: "turnover", label: "Turnover", kind: "income" },
  { key: "cos", label: "Cost of sales", kind: "cost" },
  { key: "gp", label: "Gross profit", kind: "total" },
  { key: "labour", label: "Labour", kind: "cost" },
  { key: "control", label: "Controllable costs", kind: "cost" },
  { key: "noncontrol", label: "Non-controllable costs", kind: "cost" },
  { key: "ebitda", label: "EBITDA", kind: "total" },
];

export type Pl = Record<LineKey, number>;
export type ScenarioKey = "base" | "cautious" | "strong";
export const SCENARIOS: { key: ScenarioKey; label: string; says: string }[] = [
  { key: "base", label: "Base", says: "The rest of the year runs as the year so far has, against budget." },
  { key: "cautious", label: "Cautious", says: "Sales 4% below the base from next month. Labour does not come down with them: rotas lag covers by a month." },
  { key: "strong", label: "Strong", says: "Sales 3% above the base. Half of the extra sales need extra hours." },
];

export interface Month { key: string; label: string; actual: boolean; budget: Pl; result: Pl } // result: actual, or the scenario's forecast
export interface SiteRow { siteId: string; name: string; fyBudget: number; ytdActual: number; ytdBudget: number; outturn: number; ebitdaOutturn: number; ebitdaBudget: number }
export interface Version { name: string; approved: string; sales: number; ebitda: number; note: string }

export interface Budgets {
  fyLabel: string;
  fyStart: string; fyEnd: string;
  monthsActual: number;
  scenario: ScenarioKey;
  months: Month[];
  lines: { key: LineKey; label: string; kind: "income" | "cost" | "total"; ytdActual: number; ytdBudget: number; fyBudget: number; outturn: number }[];
  sites: SiteRow[];
  scenarios: { key: ScenarioKey; label: string; says: string; sales: number; ebitda: number }[];
  versions: Version[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const FULL = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SEASON = [0.86, 0.88, 0.97, 0.98, 1.0, 1.01, 1.03, 1.04, 0.97, 0.99, 1.02, 1.26];
const WOBBLE = [0.8, -1.4, 2.1, 0.3, -0.7, 1.6, 2.4, -0.2, 1.1, 3.0, 0.4, -0.9];

// Budget ratios the group set at the start of the year, as shares of turnover.
const BUDGET = { cos: 0.29, labour: 0.295, control: 0.14, noncontrol: 0.12 };

function pl(turnover: number, cos: number, labour: number, control: number, noncontrol: number): Pl {
  const gp = turnover - cos;
  return { turnover, cos, gp, labour, control, noncontrol, ebitda: gp - labour - control - noncontrol };
}

export function fiscalYear(o: OrgSpec): { start: string; end: string; months: { y: number; m: number }[]; label: string } {
  const endMonth = FULL.indexOf(o.yearEnd.split(" ").pop()!.toLowerCase()); // "31 March" -> 2
  const startMonth = (endMonth + 1) % 12;
  // The year that contains the as-at date (30 Nov 2026).
  const startYear = startMonth <= 10 ? 2026 : 2025;
  const months = Array.from({ length: 12 }, (_, i) => ({ y: startYear + Math.floor((startMonth + i) / 12), m: (startMonth + i) % 12 }));
  const last = months[11];
  const endDay = new Date(Date.UTC(last.y, last.m + 1, 0)).getUTCDate();
  const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return {
    start: iso(months[0].y, months[0].m, 1), end: iso(last.y, last.m, endDay), months,
    label: months[0].y === last.y ? String(last.y) : `${months[0].y} to ${last.y}`,
  };
}

const monthEnd = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);

// One site's month: the budget, and what happened (actual months) or what is forecast.
function siteMonth(s: OrgSpec["sites"][number], k: number, y: number, m: number, actual: boolean, scenario: ScenarioKey, opened: boolean) {
  const sales = opened ? Math.round((s.base * 52 * SEASON[m]) / 12) : 0;
  const budget = pl(sales, Math.round(sales * BUDGET.cos), Math.round(sales * BUDGET.labour), Math.round(sales * BUDGET.control), Math.round(sales * BUDGET.noncontrol));
  if (!opened) return { budget, result: pl(0, 0, 0, 0, 0) };
  // The year so far ran a little ahead of budget on sales, behind it on labour.
  const lift = 1 + (WOBBLE[(m + k * 5) % 12] + 1.6) / 100;
  let turnover = Math.round(sales * lift);
  let labour = Math.round(turnover * (s.lab / 100));
  if (!actual && scenario === "cautious") { const base = turnover; turnover = Math.round(base * 0.96); labour = Math.round(base * (s.lab / 100)); }
  if (!actual && scenario === "strong") { const base = turnover; turnover = Math.round(base * 1.03); labour = Math.round(base * (s.lab / 100) + (turnover - base) * (s.lab / 100) * 0.5); }
  const cos = Math.round(turnover * (1 - s.gp / 100));
  const control = Math.round(turnover * 0.142);
  const noncontrol = budget.noncontrol; // rent, rates and insurance do not move with sales
  return { budget, result: pl(turnover, cos, labour, control, noncontrol) };
}

const add = (a: Pl, b: Pl): Pl => ({ turnover: a.turnover + b.turnover, cos: a.cos + b.cos, gp: a.gp + b.gp, labour: a.labour + b.labour, control: a.control + b.control, noncontrol: a.noncontrol + b.noncontrol, ebitda: a.ebitda + b.ebitda });
const ZERO = (): Pl => pl(0, 0, 0, 0, 0);

export function buildBudgets(o: OrgSpec, scenario: ScenarioKey = "base"): Budgets {
  const fy = fiscalYear(o);
  const run = (sc: ScenarioKey) => {
    const months: Month[] = [];
    const siteTotals = new Map<string, { fyBudget: number; ytdActual: number; ytdBudget: number; outturn: number; ebitdaOutturn: number; ebitdaBudget: number }>();
    for (const { y, m } of fy.months) {
      const actual = monthEnd(y, m) <= LOCKED_THROUGH;
      let budget = ZERO(), result = ZERO();
      o.sites.forEach((s, k) => {
        const opened = s.opened <= monthEnd(y, m);
        const r = siteMonth(s, k, y, m, actual, sc, opened);
        budget = add(budget, r.budget); result = add(result, r.result);
        const t = siteTotals.get(s.id) ?? { fyBudget: 0, ytdActual: 0, ytdBudget: 0, outturn: 0, ebitdaOutturn: 0, ebitdaBudget: 0 };
        t.fyBudget += r.budget.turnover; t.outturn += r.result.turnover; t.ebitdaOutturn += r.result.ebitda; t.ebitdaBudget += r.budget.ebitda;
        if (actual) { t.ytdActual += r.result.turnover; t.ytdBudget += r.budget.turnover; }
        siteTotals.set(s.id, t);
      });
      months.push({ key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${MONTHS[m]} ${String(y).slice(2)}`, actual, budget, result });
    }
    return { months, siteTotals };
  };

  const chosen = run(scenario);
  const sum = (ms: Month[], f: (x: Month) => number) => ms.reduce((a, x) => a + f(x), 0);
  const act = chosen.months.filter((x) => x.actual);
  const scenarios = SCENARIOS.map((s) => {
    const r = s.key === scenario ? chosen : run(s.key);
    return { ...s, sales: sum(r.months, (x) => x.result.turnover), ebitda: sum(r.months, (x) => x.result.ebitda) };
  });
  const fyBudget = sum(chosen.months, (x) => x.budget.turnover), fyBudgetE = sum(chosen.months, (x) => x.budget.ebitda);
  const base = scenarios.find((s) => s.key === "base")!;
  const startYear = Number(fy.start.slice(0, 4));

  return {
    fyLabel: fy.label, fyStart: fy.start, fyEnd: fy.end, monthsActual: act.length, scenario,
    months: chosen.months,
    lines: LINES.map((l) => ({
      ...l,
      ytdActual: sum(act, (x) => x.result[l.key]), ytdBudget: sum(act, (x) => x.budget[l.key]),
      fyBudget: sum(chosen.months, (x) => x.budget[l.key]), outturn: sum(chosen.months, (x) => x.result[l.key]),
    })),
    sites: o.sites.map((s) => ({ siteId: s.id, name: s.name, ...chosen.siteTotals.get(s.id)! })),
    scenarios,
    versions: [
      { name: "Budget", approved: fy.start.slice(5, 7) === "01" ? `${startYear - 1}-12-12` : `${startYear}-03-18`, sales: fyBudget, ebitda: fyBudgetE, note: "Approved by the board before the year began." },
      { name: "Reforecast 1", approved: monthEnd(Number(fy.months[3].y), fy.months[3].m), sales: Math.round(fyBudget * 0.992), ebitda: Math.round(fyBudgetE * 0.957), note: "After the first quarter: a softer spring, labour running above plan." },
      { name: "Reforecast 2", approved: "2026-11-10", sales: base.sales, ebitda: base.ebitda, note: "After October's close: the year so far, and the base case for the rest." },
    ],
  };
}

// The forecast months as a share of the year, for the screen's words.
export const forecastMonths = (b: Budgets) => b.months.filter((m) => !m.actual).length;
