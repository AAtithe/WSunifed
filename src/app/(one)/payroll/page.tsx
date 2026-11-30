import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { date, money, day } from "@/lib/format";

export const metadata = { title: "Payroll" };

const STATUS: Record<string, [string, string]> = {
  pending: ["Atrisk", "Waiting for you"], approved: ["Ontrack", "Approved"], paid: ["Done", "Paid"], draft: ["Unscheduled", "Draft"],
  rejected: ["Offtrack", "Sent back"], scheduled: ["Active", "Scheduled"], exported: ["Done", "Paid through payroll"],
};

export default async function Payroll() {
  const user = await requireCap("payroll");
  const p = await getPortal(user);
  const can = user.caps.has("payroll.approve");
  const pending = p.payroll.runs.find((r) => r.status === "pending");
  const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;

  return (
    <>
      <PageHead title="Payroll" sub="Pay runs, tronc and your people, from TeamPay"><OpenIn product="teampay" path="/dashboard/payruns" /></PageHead>
      <div className="wrap one">
        {pending && (
          <section className="card rise">
            <h2>{pending.label} pay run <span className="hcount">{date(pending.periodStart, false)} to {date(pending.periodEnd)}</span></h2>
            <div className="body">
              <div className="kpis" style={{ boxShadow: "none" }}>
                <div className="kpi"><span className="n">{money(pending.net)}</span><span className="l">Net pay</span><span className="s">paid {day(pending.payDate)} {date(pending.payDate, false)}</span></div>
                <div className="kpi"><span className="n">{money(pending.gross)}</span><span className="l">Gross</span></div>
                <div className="kpi"><span className="n">{money(pending.tax + pending.ni)}</span><span className="l">Tax and NI</span></div>
                <div className="kpi"><span className="n">{money(pending.pension)}</span><span className="l">Pension</span></div>
                <div className="kpi"><span className="n">{money(pending.employerCost)}</span><span className="l">Total cost to you</span></div>
                <div className="kpi"><span className="n">{pending.employees}</span><span className="l">People</span></div>
              </div>
              <div className="grid2" style={{ marginTop: 6 }}>
                <div>
                  <div className="dsec"><h4>What changed since last week</h4></div>
                  <ul className="steps">
                    {pending.changes.map((c) => <li key={c.label} className="step"><span className="m">•</span><span><div className="t">{c.label}</div><div className="o">{c.detail}</div></span></li>)}
                  </ul>
                </div>
                <div>
                  <div className="note">James Cole has checked this run against last week and the rota. Approve by <b>{day(pending.approveBy!)} 12:00</b> to pay on {day(pending.payDate)}. Approving here is the same approval as in TeamPay, and it is recorded against your name.</div>
                  {can ? (
                    <div className="mactions">
                      <Decide target={`payrun:${pending.id}`} decision="approved" label={`Approve ${money(pending.net)}`} done={`${pending.label} approved. TeamPay will pay ${pending.employees} people on ${day(pending.payDate)}.`} />
                      <Decide target={`payrun:${pending.id}`} decision="rejected" kind="danger" label="Send back with a question" confirm="Send this pay run back to James Cole?" done="Sent back. James Cole has been told." />
                    </div>
                  ) : <div className="cap">Your role can see pay runs but not approve them.</div>}
                </div>
              </div>
            </div>
          </section>
        )}

        <Panel title="Pay runs" right={<From source={p.payroll.source} />} pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Run</th><th>Period</th><th>Pay date</th><th className="n">People</th><th className="n">Gross</th><th className="n">Net</th><th>Status</th></tr></thead>
            <tbody>{p.payroll.runs.map((r) => (
              <tr key={r.id}><td><b>{r.label}</b> <span className="tag">{r.frequency}</span></td><td>{date(r.periodStart, false)} to {date(r.periodEnd, false)}</td><td>{date(r.payDate)}</td>
                <td className="n">{r.employees}</td><td className="n">{money(r.gross)}</td><td className="n">{money(r.net)}</td>
                <td><span className={"pill " + STATUS[r.status][0]}>{STATUS[r.status][1]}</span></td></tr>
            ))}</tbody>
          </table></div>
        </Panel>

        <div className="two">
          <Panel title="Tronc" sub="Tips and service charge, shared by points under your scheme rules" id="tronc" pad={false}>
            <table>
              <thead><tr><th>Period</th><th className="n">Pot</th><th className="n">People</th><th className="n">Per point</th><th>Status</th><th></th></tr></thead>
              <tbody>{p.payroll.tronc.map((t) => (
                <tr key={t.id}><td><b>{t.period}</b></td><td className="n">{money(t.pot)}</td><td className="n">{t.members}</td><td className="n">{money(t.perPoint, { dp: 2 })}</td>
                  <td><span className={"pill " + STATUS[t.status][0]}>{STATUS[t.status][1]}</span></td>
                  <td>{t.status === "draft" && can ? <Decide target={`tronc:${t.id}`} decision="approved" kind="small" label="Approve" done={`${t.period} tronc approved. It goes into the next weekly pay run.`} /> : null}</td></tr>
              ))}</tbody>
            </table>
          </Panel>
          <Panel title="Your people" sub="This week, by site" pad={false}>
            <table>
              <thead><tr><th>Site</th><th className="n">People</th><th className="n">Starters</th><th className="n">Leavers</th></tr></thead>
              <tbody>{p.payroll.headcount.map((h) => <tr key={h.siteId}><td>{name(h.siteId)}</td><td className="n">{h.employees}</td><td className="n">{h.starters}</td><td className="n">{h.leavers}</td></tr>)}</tbody>
            </table>
            {p.payroll.leaveRequests.length > 0 && (
              <div className="panel-b" style={{ borderTop: "1px solid var(--line)" }}>
                <div className="dsec"><h4>Holiday requests waiting</h4></div>
                {p.payroll.leaveRequests.map((l) => <div key={l.name} className="toolbar" style={{ margin: "4px 0" }}><b style={{ color: "var(--navy)" }}>{l.name}</b><span className="cap" style={{ margin: 0 }}>{l.site}, {l.dates}</span><span className="spacer" /><span className="tag">{l.days} day{l.days > 1 ? "s" : ""}</span></div>)}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
