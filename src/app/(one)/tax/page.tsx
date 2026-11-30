import { Decide } from "@/components/Decide";
import { From, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { date, daysUntil, money, TODAY } from "@/lib/format";

export const metadata = { title: "Tax and deadlines" };

const STATE: Record<string, [string, string]> = { ready_to_sign: ["Atrisk", "Ready for your signature"], prepared: ["Active", "Prepared"], in_progress: ["Unscheduled", "In progress"], filed: ["Ontrack", "Filed"], paid: ["Done", "Paid"] };

export default async function Tax() {
  const user = await requireCap("tax");
  const p = await getPortal(user);
  const v = p.tax.vat;
  return (
    <>
      <PageHead title="Tax and deadlines" sub="Every filing and payment date we hold for you, with the figures behind them" />
      <div className="wrap one">
        <section className="card rise">
          <h2>VAT return, {v.period} <span className="hcount">due {date(v.due)}, {daysUntil(v.due, TODAY)} days</span></h2>
          <div className="grid2 body">
            <table>
              <thead><tr><th>Box</th><th>What it is</th><th className="n">Amount</th></tr></thead>
              <tbody>{v.boxes.map((b) => <tr key={b.box} className={b.box === 5 ? "total" : ""}><td>{b.box}</td><td>{b.label}</td><td className="n">{money(b.value, { dp: 2 })}</td></tr>)}</tbody>
            </table>
            <div>
              {v.state === "ready_to_sign" ? (
                <>
                  <div className="note">Amira Haddad prepared this return from Signal and reconciled it to the ledger for the quarter. When you sign, it is filed with HMRC under Making Tax Digital and the payment is collected from the VAT reserve account on {date(v.due, false)}.</div>
                  {user.caps.has("tax.sign") ? (
                    <Decide target={`vat:${v.id}`} decision="signed" label={`Sign and file, ${money(v.boxes[4].value, { dp: 2 })} to pay`} confirm="Sign this VAT return and file it with HMRC?" done="Signed. Amira Haddad will confirm when HMRC acknowledges it." />
                  ) : <div className="cap">Only the owner signs VAT returns.</div>}
                </>
              ) : <div className="note" style={{ borderLeftColor: "var(--green)" }}><b>Signed and filed.</b> HMRC's acknowledgement will appear in Documents.</div>}
              <p className="cap" style={{ marginTop: 14 }}><From source={p.tax.source} /></p>
            </div>
          </div>
        </section>

        <Panel title="All deadlines" pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>What</th><th>Due</th><th className="n">Amount</th><th>Who</th><th>Status</th></tr></thead>
            <tbody>{[...p.tax.deadlines].sort((a, b) => a.due.localeCompare(b.due)).map((d) => (
              <tr key={d.id}><td><b>{d.label}</b><div className="cap" style={{ margin: 0 }}>{d.kind}</div></td><td>{date(d.due)}</td><td className="n">{money(d.amount)}</td><td>{d.owner}</td><td><span className={"pill " + STATE[d.state][0]}>{STATE[d.state][1]}</span></td></tr>
            ))}</tbody>
          </table></div>
        </Panel>
      </div>
    </>
  );
}
