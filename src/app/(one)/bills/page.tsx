import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { BarChart } from "@/components/Charts";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { compact, date, day, money } from "@/lib/format";
import { forwardingAddress, recentUploads, supplierLinks } from "@/server/features/intake";
import { Copy, Upload } from "../year-end/Upload";
import "../year-end/year-end.css";

export const metadata = { title: "Bills" };

const PILL: Record<string, [string, string]> = { pending: ["Atrisk", "Waiting"], approved: ["Ontrack", "Approved"], rejected: ["Offtrack", "Declined"], on_hold: ["Parked", "On hold"], posted: ["Done", "Posted"] };

export default async function Bills() {
  const user = await requireCap("bills");
  const p = await getPortal(user);
  const b = p.bills;
  const can = user.caps.has("bills.approve");
  const pending = b.items.filter((x) => x.status === "pending");
  const decided = b.items.filter((x) => x.status !== "pending");
  const site = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;
  const upload = user.caps.has("bills.upload") && user.side === "CLIENT";
  const [uploads, links] = upload ? await Promise.all([recentUploads(user.orgId), supplierLinks(user, p)]) : [[], []];
  const address = forwardingAddress(user.orgId);
  const UP = { queued: ["Unscheduled", "Queued to be read"], sent: ["Active", "With Autonomous AP"], failed: ["Offtrack", "Not taken, your accountant is told"], read: ["Done", "Read"] } as const;

  return (
    <>
      <PageHead title="Bills" sub="Supplier bills captured, coded and checked by Autonomous AP, then approved by you"><OpenIn product="autoap" path="/my-approvals" /></PageHead>
      <div className="wrap one">
        <div className="kpis rise">
          <div className={"kpi " + (pending.length ? "warn" : "good")}><span className="n">{pending.length}</span><span className="l">Waiting for approval</span><span className="s">{money(pending.reduce((a, x) => a + x.total, 0))}</span></div>
          <div className="kpi"><span className="n">{b.capturedThisWeek}</span><span className="l">Captured this week</span><span className="s">from email, uploads and supplier portals</span></div>
          <div className="kpi good"><span className="n">{Math.round((b.autoApproved / b.capturedThisWeek) * 100)}%</span><span className="l">Approved by your rules</span><span className="s">no one had to touch them</span></div>
          <div className="kpi"><span className="n">{b.medianHoursToApprove}h</span><span className="l">Median time to approve</span></div>
          <div className="kpi"><span className="n">{date(b.nextPaymentRun.date, false)}</span><span className="l">Next payment run</span><span className="s">{b.nextPaymentRun.bills} bills, {compact(b.nextPaymentRun.total)}</span></div>
        </div>

        {upload && (
          <Panel title="Send us a bill" sub="Upload it, email it, or give the supplier their own link. Every route ends in the same place: read, coded and checked, then here for approval." id="intake">
            <div className="two" style={{ gap: 20 }}>
              <Upload action="/bills/upload" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic" label="Choose a file" />
              <div>
                <div className="dsec"><h4>Email bills to</h4></div>
                <div className="copyrow"><code>{address}</code><Copy text={address} /></div>
                <p className="cap" style={{ marginTop: 6 }}>Forward from any inbox, or ask suppliers to send here directly. Several bills in one email are fine.</p>
                {links.length > 0 && (
                  <details style={{ marginTop: 10 }}>
                    <summary className="linkbtn" style={{ textDecoration: "none", fontWeight: 600 }}>Supplier upload links ({links.length})</summary>
                    <table style={{ marginTop: 8 }}><tbody>{links.map((l) => (
                      <tr key={l.supplier}><td>{l.supplier}</td><td style={{ textAlign: "right" }}><Copy text={l.url} label="Copy link" /></td></tr>
                    ))}</tbody></table>
                    {!links[0].live && <p className="cap" style={{ marginTop: 6 }}>Demonstration links. Autonomous AP issues the real ones once it is connected.</p>}
                  </details>
                )}
              </div>
            </div>
            {uploads.length > 0 && (
              <table style={{ marginTop: 14 }}>
                <thead><tr><th>Sent in</th><th>When</th><th className="n">Size</th><th>Status</th></tr></thead>
                <tbody>{uploads.map((u) => <tr key={u.id}><td>{u.name}</td><td>{date(u.at)} {u.at.slice(11, 16)}</td><td className="n">{Math.max(1, Math.round(u.size / 1024))} KB</td><td><span className={"pill " + UP[u.state][0]}>{UP[u.state][1]}</span></td></tr>)}</tbody>
              </table>
            )}
          </Panel>
        )}

        <Panel title="Waiting for your approval" sub="Checked for duplicates, price changes and bank detail changes before they reach you" right={<From source={b.source} />} pad={false}>
          {pending.length ? (
            <div className="tblwrap"><table>
              <thead><tr><th>Supplier</th><th>Site</th><th>Due</th><th className="n">Net</th><th className="n">VAT</th><th className="n">Total</th><th>Checks</th><th></th></tr></thead>
              <tbody>{pending.map((x) => (
                <tr key={x.id} id={x.id}>
                  <td><b style={{ color: "var(--navy)" }}>{x.supplier}</b><div className="cap" style={{ margin: 0 }}>{x.number} · {x.category} · {x.level}</div></td>
                  <td>{site(x.siteId)}</td>
                  <td>{day(x.due).slice(0, 3)} {date(x.due, false)}</td>
                  <td className="n">{money(x.net, { dp: 2 })}</td><td className="n">{money(x.vat, { dp: 2 })}</td><td className="n"><b>{money(x.total, { dp: 2 })}</b></td>
                  <td>{x.flags.length ? x.flags.map((f) => <div key={f} className="pill Atrisk" style={{ whiteSpace: "normal", marginBottom: 3 }}>{f}</div>) : <span className="mark yes" aria-label="All checks passed">✓</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{can && (<>
                    <Decide target={`bill:${x.id}`} decision="approved" kind="small" label="Approve" done={`${x.supplier} ${x.number} approved. It joins the ${date(b.nextPaymentRun.date, false)} payment run.`} />{" "}
                    <Decide target={`bill:${x.id}`} decision="on_hold" kind="small" label="Hold" done={`${x.supplier} ${x.number} is on hold. The payables desk will ask why.`} />
                  </>)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <div className="allclear"><b>Every bill is approved.</b>New ones appear here the moment they are captured and checked.</div>}
        </Panel>

        <div className="two">
          <Panel title="Biggest suppliers" sub="Spend over the last 30 days">
            <BarChart items={b.topSuppliers.map((s) => ({ label: s.name.split(" ")[0], value: s.spend }))} fmt="compact" />
          </Panel>
          <Panel title="Decided recently" pad={false}>
            <table>
              <thead><tr><th>Supplier</th><th className="n">Total</th><th>Status</th></tr></thead>
              <tbody>{decided.map((x) => <tr key={x.id}><td>{x.supplier}<div className="cap" style={{ margin: 0 }}>{x.level}</div></td><td className="n">{money(x.total, { dp: 2 })}</td><td><span className={"pill " + PILL[x.status][0]}>{PILL[x.status][1]}</span></td></tr>)}</tbody>
            </table>
          </Panel>
        </div>
      </div>
    </>
  );
}
