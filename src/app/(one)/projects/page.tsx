import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { loadProject } from "@/server/features/projects";
import { totals, type ProjectLine } from "@/server/features/projects-data";
import { decisionsFor } from "@/server/portal";
import { compact, date, day, dayNum, daysUntil, money, monthShort, TODAY } from "@/lib/format";
import { MonthChart } from "../budgets/MonthChart";
import "../budgets/budgets.css";

export const metadata = { title: "New sites" };

const STATE = { done: ["Done", "Done"], doing: ["Active", "Under way"], todo: ["Unscheduled", "To come"], at_risk: ["Atrisk", "At risk"] } as const;
const RISK = { on_track: ["Ontrack", "On track"], at_risk: ["Atrisk", "Opening at risk"], late: ["Overdue", "Late"] } as const;

function Lines({ lines, capital }: { lines: ProjectLine[]; capital: boolean }) {
  const t = totals(lines);
  return (
    <div className="tblwrap"><table>
      <thead><tr><th>{capital ? "Capital" : "Cost"}</th><th className="n">Budget</th><th className="n">Committed</th><th className="n">Spent</th><th style={{ minWidth: 110 }}>Spent of budget</th><th className="n">Left to commit</th></tr></thead>
      <tbody>
        {lines.map((l) => {
          const left = l.budget - l.committed;
          return (
            <tr key={l.category}>
              <td><b>{l.category}</b>{l.note && <div className="cap" style={{ margin: 0 }}>{l.note}</div>}</td>
              <td className="n">{money(l.budget)}</td><td className="n">{money(l.committed)}</td><td className="n">{money(l.spent)}</td>
              <td><div className="mini" aria-label={`${l.budget ? Math.round((l.spent / l.budget) * 100) : 0}% spent`}><span style={{ width: `${l.budget ? Math.min(100, (l.spent / l.budget) * 100) : 0}%` }} /></div></td>
              <td className={"n " + (left < 0 ? "var-bad" : "")}>{money(left)}</td>
            </tr>
          );
        })}
        <tr className="total"><td>Total</td><td className="n">{money(t.budget)}</td><td className="n">{money(t.committed)}</td><td className="n">{money(t.spent)}</td><td /><td className={"n " + (t.budget - t.committed < 0 ? "var-bad" : "")}>{money(t.budget - t.committed)}</td></tr>
      </tbody>
    </table></div>
  );
}

export default async function Projects() {
  const user = await requireCap("projects");
  const { source, project: p } = await loadProject(user);
  const decided = await decisionsFor(user.orgId);
  const cap = totals(p.capital), pre = totals(p.preOpening);
  const contingency = p.capital.find((l) => l.category === "Contingency");
  const over = p.capital.filter((l) => l.category !== "Contingency").reduce((a, l) => a + Math.max(0, l.committed - l.budget), 0);
  const days = daysUntil(p.openOn, TODAY);
  const canDecide = user.caps.has("books.lock");

  return (
    <>
      <PageHead title={p.name} sub={`${p.kind} in ${p.place}. ${p.closedFrom ? `Closed from ${date(p.closedFrom)}, reopening` : "Opening"} ${day(p.openOn)} ${date(p.openOn)}.`}>
        <OpenIn product="signal" path={`/?area=projects&code=${p.code}`} />
      </PageHead>
      <div className="wrap one">
        <div className="kpis rise">
          <div className="kpi"><span className="n">{days}</span><span className="l">Days to {p.closedFrom ? "reopening" : "opening"}</span><span className="s">{date(p.openOn)}</span></div>
          <div className="kpi"><span className="n">{compact(cap.budget)}</span><span className="l">Capital budget</span><span className="s">including contingency</span></div>
          <div className={"kpi " + (cap.committed > cap.budget ? "alert" : "")}><span className="n">{compact(cap.committed)}</span><span className="l">Committed</span><span className="s">{Math.round((cap.committed / cap.budget) * 100)}% of budget</span></div>
          <div className="kpi"><span className="n">{compact(cap.spent)}</span><span className="l">Spent</span><span className="s">{Math.round((cap.spent / cap.budget) * 100)}% of budget</span></div>
          <div className={"kpi " + (over > (contingency?.budget ?? 0) ? "alert" : over ? "warn" : "good")}><span className="n">{compact(contingency?.budget ?? 0)}</span><span className="l">Contingency left</span><span className="s">{over ? `${compact(over)} committed over line budgets` : "no line over budget"}</span></div>
          <div className="kpi"><span className="n">{compact(pre.budget)}</span><span className="l">Pre-opening costs</span><span className="s">through the P&amp;L, not capital</span></div>
        </div>

        {source.error && <div className="note bad">Signal did not answer: {source.error} The money is not shown in its place; milestones are.</div>}
        <div className={"note " + (p.risk.level === "on_track" ? "" : "warn")} style={p.risk.level === "on_track" ? { borderLeftColor: "var(--green)" } : undefined}>
          <span className={"pill " + RISK[p.risk.level][0]}>{RISK[p.risk.level][1]}</span> {p.risk.says}
        </div>

        <div className="two">
          <Panel title="Capital spend" sub="Cumulative, against the budget's phasing. The shaded months are forecast." right={<From source={source} />}>
            <MonthChart labels={p.spend.labels} actual={p.spend.actual} budget={p.spend.budget} actualCount={p.spend.actualCount} label="Capital spend" height={220} />
          </Panel>
          <Panel title="Milestones" sub={`From the lease to the ${p.closedFrom ? "reopening" : "opening"}`} id="milestones">
            <ul className="tl">
              {p.milestones.map((m) => (
                <li key={m.label}>
                  <span className="dt">{monthShort(m.due)}<b>{dayNum(m.due)}</b></span>
                  <span className={"pt" + (m.state === "at_risk" ? " hot" : m.state === "done" ? " ok" : "")} />
                  <span className="lb">{m.label}<span>{m.note ?? STATE[m.state][1]}</span></span>
                  <span className={"pill " + STATE[m.state][0]}>{STATE[m.state][1]}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        {p.variations.length > 0 && (
          <Panel title="Variations" sub="A change to the capital budget is drawn from the contingency, never added on top" id="variations" pad={false}>
            {p.variations.map((v) => {
              const d = decided.get("variation:" + v.id);
              return (
                <div key={v.id} className="panel-b" style={{ borderBottom: "1px solid var(--grey)" }}>
                  <div className="toolbar" style={{ marginBottom: 6 }}>
                    <b style={{ color: "var(--navy)" }}>{v.category}: {money(v.amount)}</b>
                    <span className="cap" style={{ margin: 0 }}>Raised by {v.raisedBy} on {date(v.raisedOn)}</span>
                    <span className="spacer" />
                    {d ? <span className={"pill " + (d.state === "approved" ? "Ontrack" : "Offtrack")}>{d.state === "approved" ? `Approved by ${d.by}` : `Declined by ${d.by}`}</span> : null}
                  </div>
                  <div style={{ lineHeight: 1.55 }}>{v.reason}</div>
                  {!d && canDecide && (
                    <div className="mactions">
                      <Decide target={`variation:${v.id}`} decision="approved" label={`Approve ${money(v.amount)}`} done={`Approved. ${money(v.amount)} moves from the contingency to ${v.category.toLowerCase()}.`} />
                      <Decide target={`variation:${v.id}`} decision="rejected" kind="danger" label="Decline" confirm="Decline this variation?" done="Declined. The project team has been told." />
                    </div>
                  )}
                  {!d && !canDecide && <div className="cap" style={{ marginTop: 8 }}>Your owner or finance director approves variations.</div>}
                </div>
              );
            })}
          </Panel>
        )}

        <Panel title="Capital budget" sub="What becomes the site's fixed assets, depreciated once it opens" pad={false}>
          <Lines lines={p.capital} capital />
        </Panel>

        <div className="two">
          <Panel title="Pre-opening costs" sub="Charged to the profit and loss as they happen. FRS 102 keeps them out of the cost of the building." pad={false}>
            <Lines lines={p.preOpening} capital={false} />
          </Panel>
          {p.lostTrading ? (
            <Panel title="Trading lost while closed" sub="An estimate for the decision, not a cost in the accounts">
              <div className="kpis" style={{ boxShadow: "none", marginBottom: 10 }}>
                <div className="kpi"><span className="n">{p.lostTrading.weeks}</span><span className="l">Weeks closed</span></div>
                <div className="kpi"><span className="n">{compact(p.lostTrading.sales)}</span><span className="l">Sales forgone</span></div>
                <div className="kpi"><span className="n">{compact(p.lostTrading.profit)}</span><span className="l">Profit forgone</span></div>
              </div>
              <p className="cap" style={{ margin: 0 }}>Worked from the pub&apos;s last twelve weeks of sales and its EBITDA margin. January is the quietest month, which is why the works were timed for it.</p>
            </Panel>
          ) : (
            <Panel title="What the site has to do" sub="The case the board approved">
              <p style={{ marginTop: 0, lineHeight: 1.6 }}>Payback inside four years needs about {compact(Math.round(cap.budget / 4 / 0.16))} of sales a year at a 16% EBITDA margin, roughly {compact(Math.round(cap.budget / 4 / 0.16 / 52))} a week once it has settled.</p>
              <p className="cap" style={{ margin: 0 }}>Figures from the capital budget above; the site&apos;s weekly flash joins Performance from its first week.</p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
