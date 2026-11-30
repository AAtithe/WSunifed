import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { LineChart, Ring } from "@/components/Charts";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { compact, date, dayNum, money, monthShort } from "@/lib/format";

export const metadata = { title: "Books and close" };

export default async function Books() {
  const user = await requireCap("books");
  const p = await getPortal(user);
  const k = p.books;
  const cash = k.cash.reduce((a, c) => a + c.balance, 0);
  const done = k.close.steps.filter((s) => s.state === "done").length;

  return (
    <>
      <PageHead title="Books and close" sub="Your ledger in Signal: the monthly close, cash and the lock"><OpenIn product="signal" /></PageHead>
      <div className="wrap one">
        <div className="two">
          <Panel title={`${k.close.period} close`} sub={`Starts ${date(k.close.startsOn)}. Your pack on day ${k.close.lastPackDay}.`} right={<From source={k.source} />}>
            <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
              <Ring value={done / k.close.steps.length} label={`${done} of ${k.close.steps.length} close steps done`} />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--navy)" }}>{done} of {k.close.steps.length} steps done</div>
                <div className="cap" style={{ margin: "4px 0 0" }}>Locked through <b>{date(k.lockedThrough)}</b>. Nothing in a locked month can change without a request you can see.</div>
              </div>
            </div>
            <ul className="steps" style={{ marginTop: 14 }}>
              {k.close.steps.map((s) => (
                <li key={s.label} className={"step " + s.state}><span className="m">{s.state === "done" ? "✓" : ""}</span><span><div className="t">{s.label}</div><div className="o">{s.owner}{s.note ? ` · ${s.note}` : ""}</div></span></li>
              ))}
            </ul>
          </Panel>
          <div>
            <Panel title="Cash" sub={`${compact(cash)} across ${k.cash.length} accounts, from the bank feeds`} pad={false}>
              <div className="panel-b">
                <LineChart labels={k.cashTrend.map((c) => `${dayNum(c.date)} ${monthShort(c.date)}`)} height={170} area series={[{ key: "c", label: "Cash in bank", values: k.cashTrend.map((c) => c.balance), cls: "s2" }]} fmt="compact" />
              </div>
              <table>
                <thead><tr><th>Account</th><th>Bank</th><th className="n">Balance</th></tr></thead>
                <tbody>{k.cash.map((c) => <tr key={c.account}><td>{c.account}</td><td>{c.bank}</td><td className="n">{money(c.balance)}</td></tr>)}
                  <tr className="total"><td colSpan={2}>Total</td><td className="n">{money(cash)}</td></tr></tbody>
              </table>
            </Panel>
          </div>
        </div>

        <div className="two">
          <Panel title="Questions from your accountant" sub="Answer these and the close keeps moving" id="queries" pad={false}>
            {k.queries.length ? k.queries.map((q) => (
              <div key={q.id} className="panel-b" style={{ borderBottom: "1px solid var(--grey)" }}>
                <div style={{ lineHeight: 1.55 }}>{q.question}</div>
                <div className="toolbar" style={{ margin: "10px 0 0" }}>
                  <span className="cap" style={{ margin: 0 }}>Asked {date(q.asked)} by Leo Grant</span><span className="spacer" />
                  {user.caps.has("books.lock") && (<>
                    <a className="btn small" href="/requests">Reply with detail</a>
                    <Decide target={`query:${q.id}`} decision="answered" kind="small" label="Mark as answered" done="Thanks. Leo Grant can see your answer." />
                  </>)}
                </div>
              </div>
            )) : <div className="allclear"><b>No open questions.</b>Leo Grant will ask here if anything in the bank feeds needs you.</div>}
          </Panel>
          <Panel title="Owed to you" sub="Aged debtors" pad={false}>
            <table>
              <thead><tr><th>Customer</th><th className="n">Owed</th><th className="n">Overdue</th></tr></thead>
              <tbody>{k.debtors.map((d) => <tr key={d.name}><td>{d.name}</td><td className="n">{money(d.total)}</td><td className={"n " + (d.overdue ? "var-bad" : "")}>{d.overdue ? money(d.overdue) : "–"}</td></tr>)}</tbody>
            </table>
          </Panel>
        </div>
      </div>
    </>
  );
}
