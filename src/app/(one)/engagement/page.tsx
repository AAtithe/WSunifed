import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { loadEngagement, packToRate } from "@/server/features/engagement";
import { compact, date, daysUntil, money, TODAY } from "@/lib/format";
import { Rate } from "./Rate";
import "./engagement.css";

export const metadata = { title: "Your engagement" };

const FREQ = { monthly: "a month", annual: "a year", once: "each time" } as const;
const INV = { paid: ["Done", "Paid"], due: ["Active", "Due"], overdue: ["Overdue", "Overdue"] } as const;

export default async function EngagementPage() {
  const user = await requireCap("engagement");
  const { source, e, ratings, letterSigned } = await loadEngagement(user);
  const pack = await packToRate(user);
  const lines = [...new Set(e.services.map((s) => s.serviceLine))];
  const avg = ratings.length ? ratings.reduce((a, r) => a + r.score, 0) / ratings.length : null;
  const owed = e.invoices.filter((i) => i.status !== "paid").reduce((a, i) => a + i.total, 0);
  const canSign = user.caps.has("people.manage") && user.side === "CLIENT";

  return (
    <>
      <PageHead title="Your engagement" sub="What Williams, Stanley & Co does for you, what it costs, and how we are doing"><OpenIn product="wsop" /></PageHead>
      <div className="wrap one">
        {source.error && <div className="note bad">WSOP did not answer: {source.error} Nothing is shown in its place.</div>}
        <div className="kpis rise">
          <div className="kpi"><span className="n">{e.services.length}</span><span className="l">Services</span><span className="s">across {lines.length} areas</span></div>
          <div className="kpi"><span className="n">{compact(e.monthly)}</span><span className="l">A month, ex VAT</span><span className="s">annual fees spread across the year</span></div>
          <div className={"kpi " + (owed ? "warn" : "good")}><span className="n">{owed ? compact(owed) : "Nothing"}</span><span className="l">Owed to us</span><span className="s">{!owed ? "all paid" : e.invoices.some((i) => i.status === "overdue") ? "some overdue" : "not yet due"}</span></div>
          <div className="kpi"><span className="n">{avg ? avg.toFixed(1) : "–"}</span><span className="l">Your average score</span><span className="s">{ratings.length} rating{ratings.length === 1 ? "" : "s"}</span></div>
        </div>

        <div className="two">
          {e.letter && (
            <Panel title={e.letter.title} sub={`From ${date(e.letter.effectiveFrom)}. Your current letter was signed on ${date(e.currentLetter.signed)}.`} id="letter" right={<From source={source} />}>
              <div className="dsec"><h4>What changes</h4></div>
              <ul className="changes">{e.letter.changes.map((c) => <li key={c}>{c}</li>)}</ul>
              {letterSigned ? (
                <div className="note" style={{ borderLeftColor: "var(--green)", marginTop: 14, marginBottom: 0 }}><b>Signed{letterSigned.by ? ` by ${letterSigned.by}` : ""}{letterSigned.at ? ` on ${date(letterSigned.at)}` : ""}.</b> A signed copy is in Documents.</div>
              ) : canSign ? (
                <div className="mactions">
                  <Decide target={`engagement:${e.letter.id}`} decision="signed" label="Sign the letter" confirm={`Sign the ${e.letter.title.toLowerCase()} on behalf of the group?`} done="Signed. Your client director has been told, and the signed copy will be in Documents." />
                  <span className="cap" style={{ margin: 0 }}>Please sign by {date(e.letter.signBy)}, {daysUntil(e.letter.signBy, TODAY)} days from now.</span>
                </div>
              ) : <p className="cap" style={{ marginBottom: 0 }}>Your owner signs the engagement letter.</p>}
            </Panel>
          )}

          <Panel title="How are we doing" sub="Rate each pack. Your client director reads every one, and a low score reaches them the same day.">
            {pack ? <Rate pack={pack.key} title={pack.title} /> : user.side === "WS" ? <p className="cap" style={{ marginTop: 0 }}>Ratings are the client&apos;s to give.</p> : <p className="cap" style={{ marginTop: 0 }}>Thank you: you have rated the latest pack.</p>}
            <div className="dsec" style={{ marginTop: 16 }}><h4>Ratings so far</h4></div>
            {ratings.map((r, i) => (
              <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "8px 0", borderBottom: "1px dashed var(--grey)" }}>
                <span className={"score" + (r.score <= 3 ? " low" : "")} aria-label={`${r.score} out of 5`}>{r.score}</span>
                <span><div style={{ fontSize: 13 }}><b style={{ color: "var(--navy)" }}>{e.packs.find((p) => p.key === r.key)?.title ?? r.key}</b> <span className="dash">· {r.by}, {date(r.at)}</span></div>{r.comment && <div className="cap" style={{ margin: "2px 0 0" }}>{r.comment}</div>}</span>
              </div>
            ))}
          </Panel>
        </div>

        <Panel title="Services in scope" sub="From our rate card. Prices are ex VAT." pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Service</th><th>Area</th><th className="n">Price</th><th>How often</th></tr></thead>
            <tbody>{e.services.map((s) => (
              <tr key={s.code}>
                <td><b style={{ color: "var(--navy)" }}>{s.name}</b> <span className="tag">{s.code}</span><ul className="svc-inc">{s.includes.map((x) => <li key={x}>{x}</li>)}</ul></td>
                <td>{s.serviceLine}</td>
                <td className="n">{s.price === null ? <span className="dash">By agreement</span> : money(s.price)}</td>
                <td>{FREQ[s.frequency]}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Panel>

        <Panel title="Invoices from Williams, Stanley & Co" id="invoices" pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Invoice</th><th>For</th><th>Issued</th><th>Due</th><th className="n">Net</th><th className="n">VAT</th><th className="n">Total</th><th>Status</th></tr></thead>
            <tbody>{e.invoices.map((i) => (
              <tr key={i.number}><td><b>{i.number}</b></td><td>{i.description}</td><td>{date(i.issued)}</td><td>{date(i.due)}</td>
                <td className="n">{money(i.net, { dp: 2 })}</td><td className="n">{money(i.vat, { dp: 2 })}</td><td className="n">{money(i.total, { dp: 2 })}</td>
                <td><span className={"pill " + INV[i.status][0]}>{INV[i.status][1]}</span></td></tr>
            ))}</tbody>
          </table></div>
        </Panel>
      </div>
    </>
  );
}
