import { Decide } from "@/components/Decide";
import { From, OpenIn, PageHead } from "@/components/Bits";
import { LineChart } from "@/components/Charts";
import { requireCap } from "@/server/auth";
import { packFor } from "@/server/features/boardpack";
import { SECTIONS, type BoardPack, type SectionKey } from "@/server/features/boardpack-data";
import { getPortal } from "@/server/portal";
import { date, dayNum, delta, money, monthShort, pct, signed } from "@/lib/format";
import { CommentForm } from "./CommentForm";
import "../year-end/year-end.css";

export const metadata = { title: "Board pack" };

const RATING = { High: "Overdue", Medium: "Atrisk", Low: "Ontrack" } as const;

function Section({ k, pack, open, children }: { k: SectionKey; pack: BoardPack; open: boolean; children: React.ReactNode }) {
  const title = SECTIONS.find((s) => s.key === k)!.title;
  const cs = pack.comments.filter((c) => c.section === k);
  return (
    <section className="card rise bp-sec" id={k}>
      <h2>{title} {cs.length > 0 && <span className="hcount">{cs.length} comment{cs.length === 1 ? "" : "s"}</span>}</h2>
      <div className="body">{children}</div>
      {(cs.length > 0 || open) && (
        <div className="bp-comments">
          {cs.map((c) => <div key={c.id} className="bp-c"><b>{c.by}</b> <span className="dash">· {date(c.at)} {c.at.slice(11, 16)}</span><br />{c.text}</div>)}
          {open && <CommentForm section={k} />}
        </div>
      )}
    </section>
  );
}

export default async function BoardPackPage() {
  const user = await requireCap("boardpack");
  const p = await getPortal(user);
  const pack = await packFor(user.orgId, p);
  const open = !pack.approval && !pack.source.error && user.side === "CLIENT";
  const tr = pack.cash.trend;

  return (
    <>
      <PageHead title={pack.title} sub={`${p.org.name}, ${pack.period}. Prepared by ${pack.preparedBy}, issued ${date(pack.issued)}, for the board on ${date(pack.meeting)}`}>
        <OpenIn product="insights" path="/board-pack" />
      </PageHead>
      <div className="wrap one">
        {pack.source.error && <div className="note bad">WS Insights could not give the pack: {pack.source.error}</div>}
        {pack.approval ? (
          <div className="note rise" style={{ borderLeftColor: "var(--green)" }}><b>Approved by {pack.approval.by} on {date(pack.approval.at)}.</b> The pack and every comment on it are kept as the board&apos;s record.</div>
        ) : !pack.source.error && (
          <div className="note rise toolbar" style={{ justifyContent: "space-between" }}>
            <span>Read each section, comment where the board should discuss it, then approve the pack as the record of the quarter.</span>
            {user.caps.has("boardpack.approve") && <Decide target={`boardpack:${pack.id}`} decision="approved" label="Approve the pack" confirm={`Approve the ${pack.title.toLowerCase()} as the board's record?`} done="Approved. The pack is now the board's record of the quarter." />}
          </div>
        )}

        <nav className="bp-toc" aria-label="Sections">
          {SECTIONS.map((s) => { const n = pack.comments.filter((c) => c.section === s.key).length; return <a key={s.key} href={`#${s.key}`}>{s.title}{n ? <span className="cnt">{n}</span> : null}</a>; })}
          <span style={{ marginLeft: "auto" }}><From source={pack.source} /></span>
        </nav>

        <Section k="summary" pack={pack} open={open}>
          {pack.summary.length ? <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>{pack.summary.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="cap">No summary in this pack.</p>}
        </Section>

        <Section k="pl" pack={pack} open={open}>
          {pack.pl.length ? (
            <div className="tblwrap"><table>
              <thead><tr><th>Line</th><th className="n">Actual</th><th className="n">Budget</th><th className="n">Variance</th><th className="n">%</th></tr></thead>
              <tbody>{pack.pl.map((l) => { const v = l.kind === "cost" ? l.budget - l.actual : l.actual - l.budget; return (
                <tr key={l.line} className={l.kind === "total" ? "total" : ""}><td>{l.line}</td><td className="n">{money(l.actual)}</td><td className="n">{money(l.budget)}</td><td className={"n " + (v >= 0 ? "var-good" : "var-bad")}>{money(v)}</td><td className="n">{signed(l.kind === "cost" ? -delta(l.actual, l.budget) : delta(l.actual, l.budget))}</td></tr>
              ); })}</tbody>
            </table></div>
          ) : <p className="cap">Not in this pack.</p>}
        </Section>

        <Section k="cash" pack={pack} open={open}>
          {tr.length > 1 ? (
            <>
              <div className="kpis" style={{ boxShadow: "none" }}>
                <div className="kpi"><span className="n">{money(pack.cash.opening)}</span><span className="l">At {date(tr[0].date)}</span></div>
                <div className="kpi"><span className="n">{money(pack.cash.closing)}</span><span className="l">At {date(tr[tr.length - 1].date)}</span></div>
                <div className="kpi"><span className="n">{money(pack.cash.lowest)}</span><span className="l">Lowest point</span></div>
              </div>
              <LineChart labels={tr.map((c) => `${dayNum(c.date)} ${monthShort(c.date)}`)} height={180} fmt="compact" series={[{ key: "c", label: "Cash in bank", values: tr.map((c) => c.balance), cls: "s2" }]} />
            </>
          ) : <p className="cap">No cash figures in this pack.</p>}
        </Section>

        <Section k="kpis" pack={pack} open={open}>
          {pack.kpis.length ? (
            <div className="tblwrap"><table>
              <thead><tr><th>Site</th><th className="n">Sales, last week</th><th className="n">On budget</th><th className="n">GP</th><th className="n">Labour</th><th className="n">Spend a head</th></tr></thead>
              <tbody>{pack.kpis.map((k) => (
                <tr key={k.siteId}><td><b>{k.name}</b></td><td className="n">{money(k.sales)}</td><td className={"n " + (k.sales >= k.budget ? "var-good" : "var-bad")}>{signed(delta(k.sales, k.budget))}</td><td className="n">{pct(k.gpPct)}</td><td className={"n " + (k.labourPct > 29.5 ? "var-bad" : "")}>{pct(k.labourPct)}</td><td className="n">{money(k.spendPerHead, { dp: 2 })}</td></tr>
              ))}</tbody>
            </table></div>
          ) : <p className="cap">Not in this pack.</p>}
        </Section>

        <Section k="risks" pack={pack} open={open}>
          {pack.risks.length ? (
            <div className="tblwrap"><table>
              <thead><tr><th>Risk</th><th>Rating</th><th>Owner</th><th>What is being done</th></tr></thead>
              <tbody>{pack.risks.map((r) => <tr key={r.title}><td><b>{r.title}</b></td><td><span className={"pill " + RATING[r.rating]}>{r.rating}</span></td><td>{r.owner}</td><td>{r.action}</td></tr>)}</tbody>
            </table></div>
          ) : <p className="cap">Not in this pack.</p>}
        </Section>
      </div>
    </>
  );
}
