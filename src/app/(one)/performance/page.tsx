import Link from "next/link";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { BarChart, LineChart } from "@/components/Charts";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { compact, date, dayNum, delta, money, monthShort, pct, signed } from "@/lib/format";

export const metadata = { title: "Performance" };

export default async function Performance({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const user = await requireCap("performance");
  const p = await getPortal(user);
  const perf = p.performance;
  const { site } = await searchParams;
  const chosen = site && perf.bySite[site] ? site : null;
  const series = chosen ? perf.bySite[chosen] : perf.trend;
  const labels = series.map((w) => `${dayNum(w.weekEnding)} ${monthShort(w.weekEnding)}`);
  const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;
  if (perf.source.error || series.length < 2) return (
    <>
      <PageHead title="Performance" sub="The weekly flash, from WS Insights"><OpenIn product="insights" path="/finance-pack/weekly" /></PageHead>
      <div className="wrap one"><div className="note bad">{perf.source.error ? `WS Insights is connected but could not be read: ${perf.source.error}` : "WS Insights has not sent this week's figures yet."} Nothing is shown rather than a guess.</div></div>
    </>
  );
  const tot = perf.sites.reduce((a, s) => ({ sales: a.sales + s.sales, budget: a.budget + s.budget, ly: a.ly + s.lastYear, covers: a.covers + s.covers }), { sales: 0, budget: 0, ly: 0, covers: 0 });
  const w = (k: "gpPct" | "labourPct" | "primeCostPct") => perf.sites.reduce((a, s) => a + s[k] * s.sales, 0) / tot.sales;

  return (
    <>
      <PageHead title="Performance" sub={`The weekly flash to ${date(perf.weekEnding)}, from WS Insights`}>
        <OpenIn product="insights" path="/finance-pack/weekly" />
      </PageHead>
      <div className="wrap one">
        <div className="kpis rise">
          <div className="kpi"><span className="n">{compact(tot.sales)}</span><span className="l">Sales</span><span className="s">{signed(delta(tot.sales, tot.budget))} on budget</span></div>
          <div className="kpi"><span className="n">{signed(delta(tot.sales, tot.ly))}</span><span className="l">On last year</span><span className="s">like for like</span></div>
          <div className="kpi good"><span className="n">{pct(w("gpPct"))}</span><span className="l">Gross profit</span><span className="s">wet and dry together</span></div>
          <div className={"kpi " + (w("labourPct") > 29.5 ? "warn" : "good")}><span className="n">{pct(w("labourPct"))}</span><span className="l">Labour</span><span className="s">target 29.5%</span></div>
          <div className="kpi"><span className="n">{pct(w("primeCostPct"))}</span><span className="l">Prime cost</span><span className="s">food, drink and labour</span></div>
          <div className="kpi"><span className="n">{tot.covers.toLocaleString("en-GB")}</span><span className="l">Covers</span><span className="s">{money(Math.round(tot.sales / tot.covers), { dp: 2 })} a head</span></div>
        </div>

        <Panel title={chosen ? `${name(chosen)}: weekly sales` : "Weekly sales, all sites"} sub="Twelve weeks against budget and last year" right={
          <div className="seg" role="group" aria-label="Site">
            {p.org.sites.length > 1 && <Link href="/performance" className={!chosen ? "on" : ""}>All</Link>}
            {p.org.sites.map((s) => <Link key={s.id} href={`/performance?site=${s.id}`} className={chosen === s.id || p.org.sites.length === 1 ? "on" : ""}>{s.name}</Link>)}
          </div>}>
          <LineChart labels={labels} height={260} series={[
            { key: "a", label: "Sales", values: series.map((x) => x.sales), cls: "s0" },
            { key: "b", label: "Budget", values: series.map((x) => x.budget), cls: "ghost" },
            { key: "c", label: "Last year", values: series.map((x) => x.lastYear), cls: "s3" },
          ]} />
        </Panel>

        <div className="two">
          <Panel title="By site, last week" right={<From source={perf.source} />} pad={false}>
            <div className="tblwrap">
              <table>
                <thead><tr><th>Site</th><th className="n">Sales</th><th className="n">On budget</th><th className="n">GP</th><th className="n">Labour</th><th className="n">Spend a head</th></tr></thead>
                <tbody>
                  {perf.sites.map((s) => {
                    const v = delta(s.sales, s.budget);
                    return (
                      <tr key={s.siteId}>
                        <td><Link href={`/performance?site=${s.siteId}`}><b>{name(s.siteId)}</b></Link></td>
                        <td className="n">{money(s.sales)}</td>
                        <td className={"n " + (v >= 0 ? "var-good" : "var-bad")}>{signed(v)}</td>
                        <td className="n">{pct(s.gpPct)}</td>
                        <td className={"n " + (s.labourPct > 29.5 ? "var-bad" : "")}>{pct(s.labourPct)}</td>
                        <td className="n">{money(s.spendPerHead, { dp: 2 })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Labour by site" sub="Share of sales; the dashed line is the 29.5% target">
            <BarChart items={perf.sites.map((s) => ({ label: name(s.siteId), value: Math.round(s.labourPct * 10) }))} target={295} fmt="tenthsPct" />
          </Panel>
        </div>

        {perf.pl.length > 0 && (
          <div className="two">
            <Panel title="Profit and loss, last week" sub="Group, against budget. Cost lines read favourable when under." pad={false}>
              <table>
                <thead><tr><th>Line</th><th className="n">Actual</th><th className="n">Budget</th><th className="n">Variance</th></tr></thead>
                <tbody>
                  {perf.pl.map((l) => {
                    const v = l.kind === "cost" ? l.budget - l.actual : l.actual - l.budget;
                    return (
                      <tr key={l.line} className={l.kind === "total" ? "total" : ""}>
                        <td>{l.line}</td><td className="n">{money(l.actual)}</td><td className="n">{money(l.budget)}</td>
                        <td className={"n " + (v >= 0 ? "var-good" : "var-bad")}>{money(v)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
            <Panel title="What your accountant sees" sub="Commentary from this week's flash">
              {perf.commentary.map((c) => <p key={c} style={{ margin: "0 0 12px", lineHeight: 1.6 }}>{c}</p>)}
              <p className="cap" style={{ margin: 0 }}>Written by Leo Grant on {date("2026-11-30")}.</p>
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
