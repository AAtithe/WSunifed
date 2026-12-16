import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { canSendYearEnd, yearEndFor } from "@/server/features/yearend";
import type { Line, Signature } from "@/server/features/yearend-data";
import { date, daysUntil, money, TODAY } from "@/lib/format";
import { Sign } from "./Sign";
import { Upload } from "./Upload";
import "./year-end.css";

export const metadata = { title: "Year end" };

const STATE = { requested: ["Atrisk", "Asked for"], received: ["Active", "Received"], accepted: ["Done", "Accepted"] } as const;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.xlsx,.xls,.csv";

function Statement({ lines, yearEnd }: { lines: Line[]; yearEnd: string }) {
  const y = yearEnd.slice(0, 4), py = String(Number(y) - 1);
  return (
    <div className="tblwrap"><table>
      <thead><tr><th>Line</th><th className="n">{y}</th><th className="n">{py}</th></tr></thead>
      <tbody>{lines.map((l) => <tr key={l.key} className={l.total ? "total" : ""}><td>{l.line}</td><td className="n">{money(l.now)}</td><td className="n">{money(l.prior)}</td></tr>)}</tbody>
    </table></div>
  );
}

function Signed({ s, what }: { s: Signature; what: string }) {
  return (
    <div className={"note" + (s.lapsed ? " warn" : "")} style={s.lapsed ? undefined : { borderLeftColor: "var(--green)" }}>
      <b>{s.lapsed ? `The ${what} have changed since they were approved.` : `Approved by ${s.by} on ${date(s.at)} at ${s.at.slice(11, 16)}.`}</b>{" "}
      {s.lapsed ? `${s.by}'s approval of ${date(s.at)} has lapsed and must be given again.` : "The approval holds the fingerprint of every figure; a later change to any of them lapses it."}
      <div className="ye-fp" style={{ marginTop: 6 }}>SHA-256 {s.figures}</div>
    </div>
  );
}

export default async function YearEnd() {
  const user = await requireCap("yearend");
  const y = await yearEndFor(user.orgId);
  const sign = user.caps.has("yearend.sign");
  const send = canSendYearEnd(user);
  const left = y.requests.filter((r) => r.state === "requested").length;

  return (
    <>
      <PageHead title="Year end" sub={`${y.entity}, the year to ${date(y.yearEnd)}: the accounts, the corporation tax return and what your accountant needs`}>
        <OpenIn product="signal" path="/?area=statutory" />
      </PageHead>
      <div className="wrap one">
        {y.source.error && <div className="note bad">Signal could not be read: {y.source.error} Nothing is shown in its place.</div>}
        <div className="kpis rise">
          <div className={"kpi " + (y.signed.accounts && !y.signed.accounts.lapsed ? "good" : "warn")}><span className="n">{y.signed.accounts && !y.signed.accounts.lapsed ? "Approved" : "Waiting"}</span><span className="l">Accounts</span><span className="s">Companies House by {date(y.chDue)}</span></div>
          <div className={"kpi " + (y.signed.ct600 && !y.signed.ct600.lapsed ? "good" : "warn")}><span className="n">{y.signed.ct600 && !y.signed.ct600.lapsed ? "Approved" : "Waiting"}</span><span className="l">CT600</span><span className="s">to HMRC by {date(y.ct600.fileBy)}</span></div>
          <div className="kpi"><span className="n">{money(y.ct600.tax)}</span><span className="l">Corporation tax</span><span className="s">to pay by {date(y.ct600.payBy)}</span></div>
          <div className={"kpi " + (left ? "warn" : "good")}><span className="n">{left}</span><span className="l">Documents still needed</span><span className="s">of {y.requests.length} asked for</span></div>
          <div className="kpi"><span className="n">{Math.max(0, daysUntil(y.chDue, TODAY))}</span><span className="l">Days to the filing date</span></div>
        </div>

        <div className="two">
          <Panel title="Profit and loss account" sub={`The year to ${date(y.yearEnd)}, with the year before`} right={<From source={y.source} />} pad={false}>
            <Statement lines={y.pl} yearEnd={y.yearEnd} />
          </Panel>
          <Panel title="Balance sheet" sub={`At ${date(y.yearEnd)}`} pad={false}>
            <Statement lines={y.bs} yearEnd={y.yearEnd} />
          </Panel>
        </div>

        <div className="two">
          <Panel title="Checks before approval" sub="Every check reviewed by the firm before the accounts reach a director" pad={false}>
            <table><tbody>{y.checks.map((c) => (
              <tr key={c.key}><td><span className={"mark " + (c.state === "pass" ? "yes" : "no")} aria-label={c.state === "pass" ? "Passed" : "Not passed"}>{c.state === "pass" ? "✓" : "✗"}</span> {c.title}</td><td className="cap" style={{ textAlign: "right" }}>Reviewed by {c.reviewedBy}</td></tr>
            ))}</tbody></table>
          </Panel>
          <Panel title="Approve the accounts" sub="As a director, you approve them for signing and filing at Companies House">
            {y.signed.accounts && !y.signed.accounts.lapsed ? <Signed s={y.signed.accounts} what="accounts" /> : (
              <>
                {y.signed.accounts?.lapsed && <Signed s={y.signed.accounts} what="accounts" />}
                <p style={{ marginTop: 0, lineHeight: 1.6 }}>These are the accounts {user.side === "WS" ? "the director" : "you"} will approve: profit for the year of <b>{money(y.pl.find((l) => l.key === "pat")?.now ?? 0)}</b> and net assets of <b>{money(y.bs.find((l) => l.key === "net")?.now ?? 0)}</b>. Approving records your name, the time and a fingerprint of every figure.</p>
                <div className="ye-fp">Figures SHA-256 {y.figures}</div>
                {sign ? <div className="ye-sig"><Sign target={`accounts:${y.id}`} figures={y.figures} label="Approve the accounts" confirm={`Approve the accounts of ${y.entity} for the year to ${date(y.yearEnd)}?`} done="Approved. Your accountant will file them at Companies House." /></div>
                  : <p className="cap" style={{ marginTop: 10 }}>A director approves the accounts. Your role can read them.</p>}
              </>
            )}
          </Panel>
        </div>

        <section className="card rise" id="ct600">
          <h2>Corporation tax return, CT600 <span className="hcount">the year to {date(y.yearEnd)}</span></h2>
          <div className="grid2 body">
            <table><tbody>
              <tr><td>Profit before tax, from the accounts</td><td className="n">{money(y.ct600.profits)}</td></tr>
              <tr><td>Add back depreciation</td><td className="n">{money(y.ct600.addBack)}</td></tr>
              <tr><td>Less capital allowances</td><td className="n">{money(-y.ct600.allowances)}</td></tr>
              <tr className="total"><td>Profits chargeable to corporation tax</td><td className="n">{money(y.ct600.chargeable)}</td></tr>
              <tr className="total"><td>Corporation tax at 25%</td><td className="n">{money(y.ct600.tax)}</td></tr>
            </tbody></table>
            <div>
              <div className="note">Tax of <b>{money(y.ct600.tax)}</b> is due by <b>{date(y.ct600.payBy)}</b>, and the return by {date(y.ct600.fileBy)}. {y.entity} pays it; the return is drawn from the accounts, so they are approved first.</div>
              {y.signed.ct600 && !y.signed.ct600.lapsed ? <Signed s={y.signed.ct600} what="figures" /> : sign && !(y.signed.accounts && !y.signed.accounts.lapsed) ? <p className="cap">Approve the accounts first: the return is drawn from them.</p> : sign ? (
                <Sign target={`ct600:${y.id}`} figures={y.figures} label="Approve the return" confirm="Approve this corporation tax return for filing with HMRC?" done="Approved. Your accountant will file the return with HMRC." />
              ) : <p className="cap">A director approves the return.</p>}
            </div>
          </div>
        </section>

        <Panel id="requests" title="Documents your accountant has asked for" sub={left ? `${left} still needed. Upload each against its request; your accountant accepts it in the year-end file.` : "Everything asked for is in."} pad={false}>
          {y.requests.map((r) => (
            <div key={r.key} className="ye-req">
              <div style={{ minWidth: 0 }}>
                <div className="t">{r.title}</div>
                <div className="d">{r.detail}</div>
                {r.files.length > 0 && <div className="ye-files">{r.files.map((f) => <a key={f.id} href={`/year-end/file/${f.id}`}>{f.name}</a>)}</div>}
              </div>
              <div className="r">
                <span className={"pill " + STATE[r.state][0]}>{STATE[r.state][1]}</span>
                {send && r.state !== "accepted" && <Upload action="/year-end/upload" fields={{ ref: r.key }} accept={ACCEPT} label={r.files.length ? "Send another" : "Upload"} compact />}
              </div>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}
