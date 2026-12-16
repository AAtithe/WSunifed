import { From, OpenIn, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { getPulse } from "@/server/features/pulse";
import { pulseTotals, type SitePulse } from "@/server/features/pulse-data";
import { compact, date, day, delta, money, shortDay, signed } from "@/lib/format";
import s from "./pulse.module.css";

export const metadata = { title: "Daily pulse" };

const tone = (d: number) => (d >= 0 ? s.good : s.bad);

export default async function PulsePage() {
  const user = await requireCap("pulse");
  const p = await getPulse(user);
  const totals = pulseTotals(p);
  const y = totals[totals.length - 1];
  // Small multiples share one scale, so a tall bar at one site means the same at another.
  const max = Math.max(1, ...p.sites.flatMap((x) => x.days.map((d) => Math.max(d.sales, d.budget))));

  return (
    <>
      <PageHead title="Daily pulse" sub={`${day(p.yesterday)} ${date(p.yesterday)} and the week to it, from WS Insights Daily Dish`}>
        <OpenIn product="insights" path="/daily-dish/daily-sales-report" />
      </PageHead>
      <div className="wrap one">
        {p.source.error && <div className="note bad"><b>WS Insights did not answer.</b> {p.source.error} Nothing is shown rather than guessed.</div>}

        {y && (
          <div className="kpis rise">
            <div className="kpi"><span className="n">{compact(y.sales)}</span><span className="l">Sales yesterday</span><span className="s">{user.sites ? p.sites.map((x) => x.name).join(", ") : "all sites"}</span></div>
            <div className={"kpi " + (y.sales >= y.budget ? "good" : "alert")}><span className="n">{signed(delta(y.sales, y.budget))}</span><span className="l">On budget</span><span className="s">{money(y.sales - y.budget)}</span></div>
            <div className="kpi"><span className="n">{signed(delta(y.sales, y.lastWeek))}</span><span className="l">On last Sunday</span></div>
            <div className="kpi"><span className="n">{signed(delta(y.sales, y.lastYear))}</span><span className="l">On last year</span></div>
            <div className="kpi"><span className="n">{y.covers.toLocaleString("en-GB")}</span><span className="l">Covers</span></div>
            <div className="kpi"><span className="n">{money(Math.round(y.sales / Math.max(1, y.covers)), { dp: 2 })}</span><span className="l">Spend a head</span></div>
          </div>
        )}

        <div className={s.strip} aria-label="The last seven days">
          {totals.map((t, i) => {
            const v = delta(t.sales, t.budget);
            return (
              <div key={t.date} className={s.day + (i === totals.length - 1 ? " " + s.on : "")}>
                <div className={s.k}>{shortDay(t.date)} {date(t.date, false)}</div>
                <div className={s.n}>{compact(t.sales)}</div>
                <div className={s.v + " " + tone(v)}>{signed(v)} on budget</div>
              </div>
            );
          })}
        </div>

        <Panel title="By site" sub="Seven days to yesterday, every site on the same scale" right={<From source={p.source} />}>
          <div className={s.legend}><span><i className={s.lb} />Sales</span><span><i className={s.ly} />Yesterday</span><span><i className={s.lt} />Budget</span></div>
          <div className={s.sites}>
            {p.sites.map((x) => <SiteCard key={x.siteId} site={x} max={max} />)}
          </div>
          {!p.sites.length && <div className="allclear"><b>No sites to show.</b></div>}
        </Panel>
      </div>
    </>
  );
}

function SiteCard({ site, max }: { site: SitePulse; max: number }) {
  const y = site.days[site.days.length - 1];
  const W = 280, H = 76, B = 14, bw = W / site.days.length;
  const v = delta(y.sales, y.budget);
  return (
    <article className={s.site} id={site.siteId}>
      <div className={s.head}><h3>{site.name}</h3><span>{site.area}</span>{y.weather.condition && <span className={s.wx}>{y.weather.condition}, {y.weather.tempC}°C</span>}</div>
      <div className={s.body}>
        <div className={s.figs}>
          <div><b>{compact(y.sales)}</b><span className={tone(v)}>{signed(v)} on budget</span></div>
          <div><b>{y.covers.toLocaleString("en-GB")}</b><span>covers</span></div>
          <div><b>{money(y.spendPerHead, { dp: 2 })}</b><span>a head</span></div>
        </div>
        <svg className={s.mini} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${site.name}, sales for the last seven days against budget`}>
          {site.days.map((d, i) => {
            const h = ((H - B - 4) * d.sales) / max, bh = ((H - B - 4) * d.budget) / max, x = i * bw;
            return (
              <g key={d.date}>
                <title>{`${shortDay(d.date)} ${date(d.date, false)}: ${money(d.sales)} against ${money(d.budget)} budget, ${d.covers} covers`}</title>
                <rect className={s.bar + (i === site.days.length - 1 ? " " + s.y : "")} x={x + bw * 0.18} y={H - B - h} width={bw * 0.64} height={h} rx={3} />
                <line className={s.tick} x1={x + bw * 0.1} x2={x + bw * 0.9} y1={H - B - bh} y2={H - B - bh} />
                <rect x={x} y={0} width={bw} height={H} fill="transparent" />
                <text x={x + bw / 2} y={H - 2} textAnchor="middle">{shortDay(d.date).slice(0, 2)}</text>
              </g>
            );
          })}
        </svg>
        <div className={s.voice}>
          {site.reviews ? (
            <>
              <span className={s.stars}>{site.reviews.average.toFixed(1)} out of 5</span> <span className={s.meta}>from {site.reviews.count.toLocaleString("en-GB")} Google reviews</span>
              {site.reviews.recent.slice(0, 2).map((r) => <q key={r.text}>{r.stars} stars: {r.text}</q>)}
            </>
          ) : <span className={s.meta}>Reviews are read from WS Insights once mapped.</span>}
          <div className={s.meta} style={{ marginTop: 6 }}>
            {site.mysteryDiner ? <>Mystery diner <b style={{ color: "var(--navy)" }}>{site.mysteryDiner.score}%</b> on {date(site.mysteryDiner.visited, false)}. {site.mysteryDiner.note}</> : "No mystery diner visit yet."}
          </div>
        </div>
      </div>
    </article>
  );
}
