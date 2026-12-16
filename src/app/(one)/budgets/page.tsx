import Link from "next/link";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { isScenario, loadBudgets } from "@/server/features/budgets";
import { forecastMonths, SCENARIOS } from "@/server/features/budgets-data";
import { compact, date, delta, money, signed } from "@/lib/format";
import { MonthChart } from "./MonthChart";
import "./budgets.css";

export const metadata = { title: "Budgets and forecasts" };

// Favourable is up for income and profit, down for costs.
const fav = (kind: string, actual: number, budget: number) => (kind === "cost" ? budget - actual : actual - budget);

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ scenario?: string }> }) {
  const user = await requireCap("budgets");
  const sp = await searchParams;
  const scenario = isScenario(sp.scenario) ? sp.scenario : "base";
  const view = await loadBudgets(user, scenario);
  const b = view.demo;

  if (!b) {
    return (
      <>
        <PageHead title="Budgets and forecasts" sub="The year's budget, what has happened and the outturn, from WS Insights"><OpenIn product="insights" path="/forecasting" /></PageHead>
        <div className="wrap one">
          {view.source.error && <div className="note bad">WS Insights did not answer: {view.source.error} Nothing is shown in its place.</div>}
          <Panel title="Outturn by line" right={<From source={view.source} />} pad={false}>
            <table>
              <thead><tr><th>Line</th><th className="n">Year to date</th><th className="n">Rest of year</th><th className="n">Outturn</th><th className="n">Budget</th><th className="n">Difference</th></tr></thead>
              <tbody>{(view.live ?? []).map((l) => <tr key={l.line}><td>{l.line}</td><td className="n">{money(l.ytd)}</td><td className="n">{money(l.restOfYear)}</td><td className="n">{money(l.outturn)}</td><td className="n">{money(l.budget)}</td><td className="n">{money(l.outturn - l.budget)}</td></tr>)}</tbody>
            </table>
          </Panel>
        </div>
      </>
    );
  }

  const L = (k: string) => b.lines.find((l) => l.key === k)!;
  const turnover = L("turnover"), ebitda = L("ebitda");
  const fcast = forecastMonths(b);
  const sc = SCENARIOS.find((s) => s.key === scenario)!;

  return (
    <>
      <PageHead title="Budgets and forecasts" sub={`Financial year ${b.fyLabel}: ${b.monthsActual} months of actuals, ${fcast} forecast on the ${sc.label.toLowerCase()} case`}>
        <OpenIn product="insights" path="/forecasting" />
      </PageHead>
      <div className="wrap one">
        <div className="kpis rise">
          <div className="kpi"><span className="n">{compact(turnover.fyBudget)}</span><span className="l">Turnover budget</span><span className="s">for the year</span></div>
          <div className={"kpi " + (turnover.outturn >= turnover.fyBudget ? "good" : "warn")}><span className="n">{compact(turnover.outturn)}</span><span className="l">Turnover outturn</span><span className="s">{signed(delta(turnover.outturn, turnover.fyBudget))} on budget</span></div>
          <div className="kpi"><span className="n">{compact(ebitda.fyBudget)}</span><span className="l">EBITDA budget</span><span className="s">{((ebitda.fyBudget / turnover.fyBudget) * 100).toFixed(1)}% of turnover</span></div>
          <div className={"kpi " + (ebitda.outturn >= ebitda.fyBudget ? "good" : "alert")}><span className="n">{compact(ebitda.outturn)}</span><span className="l">EBITDA outturn</span><span className="s">{money(ebitda.outturn - ebitda.fyBudget)} on budget</span></div>
          <div className={"kpi " + (ebitda.ytdActual >= ebitda.ytdBudget ? "good" : "warn")}><span className="n">{compact(ebitda.ytdActual)}</span><span className="l">EBITDA so far</span><span className="s">{money(ebitda.ytdActual - ebitda.ytdBudget)} on budget</span></div>
        </div>

        <Panel title="Which case for the rest of the year" sub="Each case changes the forecast months only. The months already closed stay as they are.">
          <div className="scen">
            {b.scenarios.map((s) => (
              <Link key={s.key} href={s.key === "base" ? "/budgets" : `/budgets?scenario=${s.key}`} className={s.key === scenario ? "on" : ""} aria-current={s.key === scenario ? "true" : undefined}>
                <div className="k">{s.label} case</div>
                <div className="v">{compact(s.ebitda)}</div>
                <div className="s">EBITDA for the year, {money(s.ebitda - ebitda.fyBudget)} on budget. {s.says}</div>
              </Link>
            ))}
          </div>
        </Panel>

        <div className="two">
          <Panel title="Turnover by month" sub="The shaded months are forecast" right={<From source={view.source} />}>
            <MonthChart labels={b.months.map((m) => m.label)} actual={b.months.map((m) => m.result.turnover)} budget={b.months.map((m) => m.budget.turnover)} actualCount={b.monthsActual} label="Turnover" fromZero={false} />
          </Panel>
          <Panel title="EBITDA by month" sub="December carries the year, as it always does">
            <MonthChart labels={b.months.map((m) => m.label)} actual={b.months.map((m) => m.result.ebitda)} budget={b.months.map((m) => m.budget.ebitda)} actualCount={b.monthsActual} label="EBITDA" />
          </Panel>
        </div>

        <Panel title="Profit and loss for the year" sub="Cost lines read favourable when under budget" pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Line</th><th className="n">So far</th><th className="n">Budget so far</th><th className="n">Difference</th><th className="n">Budget for the year</th><th className="n">Outturn</th><th className="n">Difference</th></tr></thead>
            <tbody>{b.lines.map((l) => {
              const v1 = fav(l.kind, l.ytdActual, l.ytdBudget), v2 = fav(l.kind, l.outturn, l.fyBudget);
              return (
                <tr key={l.key} className={l.kind === "total" ? "total" : ""}>
                  <td>{l.label}</td><td className="n">{money(l.ytdActual)}</td><td className="n">{money(l.ytdBudget)}</td>
                  <td className={"n " + (v1 >= 0 ? "var-good" : "var-bad")}>{money(v1)}</td>
                  <td className="n">{money(l.fyBudget)}</td><td className="n">{money(l.outturn)}</td>
                  <td className={"n " + (v2 >= 0 ? "var-good" : "var-bad")}>{money(v2)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        </Panel>

        <div className="two">
          <Panel title="By site" sub="Turnover, and EBITDA after each site's share of rent and rates" pad={false}>
            <div className="tblwrap"><table>
              <thead><tr><th>Site</th><th className="n">So far</th><th className="n">On budget</th><th className="n">Outturn</th><th className="n">EBITDA</th><th className="n">On budget</th></tr></thead>
              <tbody>{b.sites.map((s) => {
                const v = delta(s.ytdActual, s.ytdBudget), e = s.ebitdaOutturn - s.ebitdaBudget;
                return (
                  <tr key={s.siteId}><td><b>{s.name}</b></td><td className="n">{money(s.ytdActual)}</td>
                    <td className={"n " + (v >= 0 ? "var-good" : "var-bad")}>{signed(v)}</td><td className="n">{money(s.outturn)}</td>
                    <td className="n">{money(s.ebitdaOutturn)}</td><td className={"n " + (e >= 0 ? "var-good" : "var-bad")}>{money(e)}</td></tr>
                );
              })}</tbody>
            </table></div>
          </Panel>
          <Panel title="Forecast versions" sub="Each reforecast is kept, so you can see how the view of the year moved" pad={false}>
            <table>
              <thead><tr><th>Version</th><th>Agreed</th><th className="n">Turnover</th><th className="n">EBITDA</th></tr></thead>
              <tbody>{b.versions.map((v) => (
                <tr key={v.name}><td><b>{v.name}</b><div className="cap" style={{ margin: 0 }}>{v.note}</div></td><td style={{ whiteSpace: "nowrap" }}>{date(v.approved)}</td><td className="n">{money(v.sales)}</td><td className="n">{money(v.ebitda)}</td></tr>
              ))}</tbody>
            </table>
          </Panel>
        </div>
      </div>
    </>
  );
}
