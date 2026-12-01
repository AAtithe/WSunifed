import Link from "next/link";
import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { MenuChart } from "@/components/MenuChart";
import { requireCap } from "@/server/auth";
import { getMenu } from "@/server/features/menu";
import { adviseMenu } from "@/server/features/menu-data";
import { getPortal } from "@/server/portal";
import { money, pct } from "@/lib/format";

export const metadata = { title: "Menu and margin" };

const LABEL = { star: ["Done", "Star"], ploughhorse: ["Active", "Ploughhorse"], puzzle: ["Atrisk", "Puzzle"], dog: ["Offtrack", "Dog"] } as const;

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ site?: string; course?: string }> }) {
  const user = await requireCap("menu");
  const { site, course } = await searchParams;
  const [m, p] = await Promise.all([getMenu(user, site ?? null), getPortal(user)]);
  const units = m.dishes.reduce((a, d) => a + d.units, 0);
  const contribution = m.dishes.reduce((a, d) => a + d.contribution, 0);
  const net = m.dishes.reduce((a, d) => a + d.netPrice * d.units, 0);
  const advice = adviseMenu(m);
  const lines = m.courses.find((c) => c.category === course) ?? m.courses.find((c) => c.category === "Mains") ?? m.courses[0];
  const shown = m.dishes.filter((d) => d.category === lines.category);
  const q = (extra: Record<string, string | undefined>) => "/menu?" + new URLSearchParams(Object.entries({ site: m.siteId ?? undefined, course: lines.category, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;
  const disc = m.discounts.filter((d) => !m.siteId || d.siteId === m.siteId);
  const bySite = p.org.sites.filter((s) => !m.siteId || s.id === m.siteId).map((s) => {
    const rows = disc.filter((d) => d.siteId === s.id);
    return { id: s.id, discounts: rows.filter((r) => r.kind === "discount").reduce((a, r) => a + r.amount, 0), voids: rows.filter((r) => r.kind === "void").reduce((a, r) => a + r.amount, 0), sales: (p.performance.sites.find((x) => x.siteId === s.id)?.sales ?? 0) * 4 };
  });
  const reasons = [...new Set(disc.map((d) => d.reason))].map((reason) => {
    const rows = disc.filter((d) => d.reason === reason);
    return { reason, kind: rows[0].kind, count: rows.reduce((a, r) => a + r.count, 0), amount: rows.reduce((a, r) => a + r.amount, 0) };
  }).sort((a, b) => b.amount - a.amount);

  return (
    <>
      <PageHead title="Menu and margin" sub="The last four weeks by dish, from WS Insights DishIQ"><OpenIn product="insights" path="/dishiq/dishes" /></PageHead>
      <div className="wrap one">
        {m.source.error && <div className="note bad"><b>WS Insights did not answer.</b> {m.source.error} Nothing is shown rather than guessed.</div>}
        <div className="kpis rise">
          <div className="kpi"><span className="n">{units.toLocaleString("en-GB")}</span><span className="l">Dishes sold</span></div>
          <div className="kpi good"><span className="n">{pct(net ? (contribution / net) * 100 : 0)}</span><span className="l">Food gross profit</span><span className="s">before VAT</span></div>
          <div className="kpi"><span className="n">{money(contribution)}</span><span className="l">Margin made</span></div>
          <div className="kpi"><span className="n">{money(m.marginLine, { dp: 2 })}</span><span className="l">Average margin a dish</span></div>
          <div className="kpi warn"><span className="n">{money(disc.reduce((a, d) => a + d.amount, 0))}</span><span className="l">Discounts and voids</span></div>
        </div>

        <Panel title={`Where each dish sits: ${lines.category.toLowerCase()}`} sub="Each dish against its own course: the dashed lines are that course's average sales and cash margin a plate" right={
          <div className="seg" role="group" aria-label="Site">
            {p.org.sites.length > 1 && <Link href={q({ site: undefined })} className={!m.siteId ? "on" : ""}>All</Link>}
            {p.org.sites.map((s) => <Link key={s.id} href={q({ site: s.id })} className={m.siteId === s.id || p.org.sites.length === 1 ? "on" : ""}>{s.name}</Link>)}
          </div>}>
          <div className="seg" role="group" aria-label="Course" style={{ marginBottom: 12 }}>
            {m.courses.map((c) => <Link key={c.category} href={q({ course: c.category })} className={c.category === lines.category ? "on" : ""}>{c.category}</Link>)}
          </div>
          <div className="home-grid">
            <MenuChart points={shown.map(({ id, name, units, marginEach, gpPct, quadrant }) => ({ id, name, units, marginEach, gpPct, quadrant }))} unitsLine={lines.popularityLine * lines.units} marginLine={lines.marginLine} />
            <div>
              <div className="dsec"><h4>Three things to do</h4></div>
              {advice.map((a, i) => (
                <div key={a.title} className="note" style={{ marginBottom: 10 }}>
                  <b>{i + 1}. {a.title}.</b> {a.detail}{a.impact !== null && <> <b>About {money(a.impact)}.</b></>}
                </div>
              ))}
              <p className="cap"><From source={m.source} /></p>
            </div>
          </div>
        </Panel>

        <Panel title="Every dish" sub="Ordered by the margin it made. Each group is against the dish's own course." pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Dish</th><th>Course</th><th className="n">Menu price</th><th className="n">Cost</th><th className="n">GP</th><th className="n">Sold</th><th className="n">Margin made</th><th>Group</th></tr></thead>
            <tbody>{m.dishes.map((d) => (
              <tr key={d.id} id={d.id}><td><b>{d.name}</b></td><td>{d.category}</td><td className="n">{money(d.price, { dp: 2 })}</td><td className="n">{money(d.cost, { dp: 2 })}</td>
                <td className="n">{pct(d.gpPct)}</td><td className="n">{d.units.toLocaleString("en-GB")}</td><td className="n">{money(d.contribution)}</td>
                <td><span className={"pill " + LABEL[d.quadrant][0]}>{LABEL[d.quadrant][1]}</span></td></tr>
            ))}</tbody>
          </table></div>
        </Panel>

        <div className="two">
          <Panel title="Discounts and voids by site" sub="Share of four weeks' sales" pad={false}>
            <table>
              <thead><tr><th>Site</th><th className="n">Discounts</th><th className="n">Voids</th><th className="n">Of sales</th></tr></thead>
              <tbody>{bySite.map((r) => (
                <tr key={r.id}><td>{name(r.id)}</td><td className="n">{money(r.discounts)}</td><td className="n">{money(r.voids)}</td>
                  <td className={"n " + (r.sales && ((r.discounts + r.voids) / r.sales) * 100 > 3 ? "var-bad" : "")}>{r.sales ? pct(((r.discounts + r.voids) / r.sales) * 100) : "–"}</td></tr>
              ))}</tbody>
            </table>
          </Panel>
          <Panel title="By reason" pad={false}>
            <table>
              <thead><tr><th>Reason</th><th>Kind</th><th className="n">Times</th><th className="n">Value</th></tr></thead>
              <tbody>{reasons.map((r) => <tr key={r.reason}><td>{r.reason}</td><td><span className="tag">{r.kind === "void" ? "Void" : "Discount"}</span></td><td className="n">{r.count}</td><td className="n">{money(r.amount)}</td></tr>)}</tbody>
            </table>
          </Panel>
        </div>
      </div>
    </>
  );
}
