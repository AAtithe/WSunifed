import Link from "next/link";
import "./cash.css";
import { From, PageHead, Panel } from "@/components/Bits";
import { CashChart } from "@/components/CashChart";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { cashFor } from "@/server/features/cash";
import { categoryWords, INFLOWS, parseLevers, type CashCategory } from "@/server/features/cash-engine";
import { compact, date, dayNum, money, monthShort } from "@/lib/format";

export const metadata = { title: "Cash forecast" };

const ORDER: CashCategory[] = ["Takings", "Service charge", "Debtors", "Supplier bills", "Expected supplier spend", "Overheads", "Payroll", "Tronc", "PAYE and NI", "Pension", "VAT", "Corporation tax", "Rent", "Loan", "What if"];
const SOURCE: Partial<Record<CashCategory, string>> = {
  Takings: "WS Insights", "Service charge": "TeamPay", Debtors: "Signal", "Supplier bills": "Autonomous AP", "Expected supplier spend": "Autonomous AP",
  Payroll: "TeamPay", Tronc: "TeamPay", "PAYE and NI": "Signal", Pension: "Signal", VAT: "Signal", "Corporation tax": "Signal", Rent: "Signal", Loan: "Signal",
};

export default async function Cash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireCap("cash");
  const p = await getPortal(user);
  const q = await searchParams;
  const levers = parseLevers(q);
  const testing = levers.salesChangePct !== 0 || levers.delayBillsDays !== 0 || levers.extraSpend > 0;
  const f = await cashFor(user, p, levers);
  const base = testing ? await cashFor(user, p) : f;
  const W = f.weeks;
  const lowIdx = f.low.n - 1;
  const cats = ORDER.filter((c) => W.some((w) => w.byCategory[c]));
  const short = (iso: string) => `${dayNum(iso)} ${monthShort(iso)}`;
  const below = f.belowFloor;
  const lowDiff = f.low.closing - base.low.closing;

  return (
    <>
      <PageHead title="Cash forecast" sub={`The next 13 weeks, from ${date(W[0].start)} to ${date(W[W.length - 1].end)}, from every product joined up`} />
      <div className="wrap one">
        <div className="kpis rise">
          <div className="kpi"><span className="n">{compact(f.opening)}</span><span className="l">In the bank today</span><span className="s">{p.books.cash.length} accounts</span></div>
          <div className={"kpi " + (f.low.closing < f.floor ? "alert" : f.low.closing < f.floor * 1.25 ? "warn" : "good")}><span className="n">{compact(f.low.closing)}</span><span className="l">Lowest point</span><span className="s">week of {short(f.low.start)}</span></div>
          <div className="kpi"><span className="n">{compact(f.closing)}</span><span className="l">In 13 weeks</span><span className="s">{f.closing >= f.opening ? "up" : "down"} {compact(Math.abs(f.closing - f.opening))}</span></div>
          <div className="kpi"><span className="n">{compact(f.totalIn)}</span><span className="l">Money in</span><span className="s">takings, tronc, debtors</span></div>
          <div className="kpi"><span className="n">{compact(f.totalOut)}</span><span className="l">Money out</span><span className="s">suppliers, pay, tax, rent</span></div>
          <div className={"kpi " + (below.length ? "alert" : "good")}><span className="n">{below.length}</span><span className="l">Weeks below floor</span><span className="s">floor {compact(f.floor)}</span></div>
        </div>

        <div className={"note rise " + (below.length ? "bad" : "")} id="low">
          <b>{below.length ? `Cash goes below your ${money(f.floor)} floor in ${below.length} week${below.length === 1 ? "" : "s"}.` : `Cash stays above your ${money(f.floor)} floor throughout.`}</b>{" "}
          The lowest point is the week of {date(f.low.start)}, at {money(f.low.closing)}. The biggest payments that week:
          <ul className="causes">
            {f.low.causes.map((c) => <li key={c.category}><span>{categoryWords(c.category)}{c.label !== categoryWords(c.category) ? `: ${c.label}` : ""}</span><b>{money(-c.amount)}</b></li>)}
          </ul>
        </div>

        <Panel title="The next 13 weeks" sub={testing ? "With your what-if changes applied" : "Cash at the end of each week against your floor"} right={<From source={p.books.source} />}>
          <CashChart floor={f.floor} lowIndex={lowIdx} points={W.map((w) => ({ label: short(w.start), opening: w.opening, totalIn: w.totalIn, totalOut: w.totalOut, closing: w.closing }))} />
        </Panel>

        <Panel title="What if" sub="Test a change. Nothing is saved; the figures are worked again on the server.">
          <form className="levers" method="get" action="/cash">
            <label>Sales
              <select name="sales" defaultValue={String(levers.salesChangePct)}>
                {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((v) => <option key={v} value={v}>{v === 0 ? "As forecast" : `${v > 0 ? "+" : ""}${v}%`}</option>)}
              </select>
            </label>
            <label>Pay supplier bills
              <select name="delay" defaultValue={String(levers.delayBillsDays)}>
                {[0, 7, 14, 21, 30].map((v) => <option key={v} value={v}>{v === 0 ? "When due" : `${v} days later`}</option>)}
              </select>
            </label>
            <label>One-off payment, £
              <input name="extra" inputMode="numeric" placeholder="e.g. 40000" defaultValue={levers.extraSpend ? String(levers.extraSpend / 100) : ""} />
            </label>
            <label>In week
              <select name="week" defaultValue={String(levers.extraWeek)}>
                {W.map((w) => <option key={w.n} value={w.n}>{w.n}, from {short(w.start)}</option>)}
              </select>
            </label>
            <button className="btn primary">Work it out</button>
            {testing ? <Link className="btn" href="/cash">Reset</Link> : <span />}
          </form>
          {testing && (
            <p className="cap" style={{ margin: "12px 0 0" }}>
              Against the forecast as it stands, the lowest point moves {lowDiff >= 0 ? "up" : "down"} by {money(Math.abs(lowDiff))} to {money(f.low.closing)}, and you end the 13 weeks at {money(f.closing)} instead of {money(base.closing)}.
            </p>
          )}
        </Panel>

        <Panel title="Week by week" sub="Every category, and the product each figure comes from" pad={false}>
          <div className="tblwrap">
            <table className="cashgrid">
              <thead>
                <tr><th>Week starting</th>{W.map((w) => <th key={w.n} className={"n" + (w.n - 1 === lowIdx ? " low" : "")}>{short(w.start)}</th>)}</tr>
              </thead>
              <tbody>
                <tr className="sub"><td>Cash at the start</td>{W.map((w) => <td key={w.n} className="n">{money(w.opening)}</td>)}</tr>
                {cats.map((c) => (
                  <tr key={c} className={INFLOWS.includes(c) ? "in" : ""}>
                    <td title={SOURCE[c] ? `From ${SOURCE[c]}` : undefined}>{categoryWords(c)}{SOURCE[c] && <div className="cap" style={{ margin: 0 }}>{SOURCE[c]}</div>}</td>
                    {W.map((w) => <td key={w.n} className={"n" + ((w.byCategory[c] ?? 0) < 0 ? " neg" : "")}>{w.byCategory[c] ? money(w.byCategory[c]!) : "–"}</td>)}
                  </tr>
                ))}
                <tr className="total"><td>Cash at the end</td>{W.map((w) => <td key={w.n} className={"n" + (w.closing < f.floor ? " low" : "")}>{money(w.closing)}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="What is in each week" sub="Open a week to see every payment and receipt in it" pad={false}>
          {W.map((w) => (
            <details key={w.n} className="weekdet" open={w.n - 1 === lowIdx}>
              <summary>
                <b>Week {w.n}</b><span>{date(w.start, false)} to {date(w.end, false)}</span><span className="sp" />
                <span className="var-good">{money(w.totalIn)} in</span><span className="var-bad">{money(-w.totalOut)} out</span>
                <b>{money(w.closing)}</b>
              </summary>
              <div className="lines">
                {[...w.ins, ...w.outs].map((l, i) => <div key={i}><span>{categoryWords(l.category)}: {l.label} <span className="dash">· {date(l.date, false)}</span></span><span className={l.amount < 0 ? "var-bad" : "var-good"}>{money(l.amount)}</span></div>)}
              </div>
            </details>
          ))}
        </Panel>

        <Panel title="What this rests on">
          <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            {f.notes.map((n) => <li key={n}>{n}</li>)}
            <li>Takings arrive as cash on the day and card money two days later, VAT included; the VAT is paid back to HMRC on the return's due date.</li>
            <li>Tronc is collected as service charge through the month and paid to the team through the pay run the month after.</li>
            <li>The floor is your cash floor in Alerts. {user.caps.has("alerts.manage") ? <Link href="/alerts#settings">Change it</Link> : "Your owner can change it."}</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
