import Link from "next/link";
import { Lines, From, Panel, More, Icon } from "@/components/Bits";
import { LineChart, Spark } from "@/components/Charts";
import { requireUser } from "@/server/auth";
import { actionsFor, getPortal } from "@/server/portal";
import { featureActions } from "@/server/features/registry";
import { compact, date, dayNum, delta, dueWords, money, monthShort, pct, signed, TODAY, daysUntil, day } from "@/lib/format";

export const metadata = { title: "Today" };

// The group's budgeted margin and labour targets for the year (WS Insights budget).
const GP_BUDGET = 71.0;
// The most urgent few are shown; the rest fold away, so the list stays one you can act on.
const SHOW = 6;

const ICON: Record<string, string> = { teampay: "pay", autoap: "bills", signal: "books", insights: "chart", wsop: "chat" };

export default async function Today({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  const user = await requireUser();
  const p = await getPortal(user);
  const { closed } = await searchParams;
  const order = { now: 0, soon: 1, later: 2 } as const;
  const acts = [...actionsFor(user, p), ...(await featureActions(user, p))].sort((a, b) => order[a.urgency] - order[b.urgency] || (a.due ?? "9").localeCompare(b.due ?? "9"));
  const perf = p.performance;
  const t = perf.trend;
  const hasTrend = t.length >= 2;
  const last = t[t.length - 1] ?? { weekEnding: "", sales: 0, budget: 0, lastYear: 0 }, prev = t[t.length - 2] ?? last;
  const s = perf.sites;
  const sum = (k: "sales" | "covers") => s.reduce((a, x) => a + x[k], 0);
  const wavg = (k: "gpPct" | "labourPct" | "primeCostPct") => s.reduce((a, x) => a + x[k] * x.sales, 0) / Math.max(1, sum("sales"));
  const vsBudget = delta(last.sales, last.budget);
  const cash = p.books.cash.reduce((a, c) => a + c.balance, 0);
  const first = user.name.split(" ")[0];
  const ahead = s.filter((x) => x.sales >= x.budget).length;
  const due = acts.filter((a) => a.urgency !== "later");

  const labels = t.map((w) => `${dayNum(w.weekEnding)} ${monthShort(w.weekEnding)}`);
  const close = p.books.close;
  const done = close.steps.filter((x) => x.state === "done").length;

  return (
    <>
      <section className="hero">
        <Lines />
        <div className="hero-in">
          <div className="eyebrow">{day(TODAY)} {date(TODAY)}</div>
          <h1>Good morning, {first}.</h1>
          {user.caps.has("performance") && hasTrend ? (
            <p className="lede">
              Last week {user.sites ? p.org.sites.map((x) => x.name).join(" and ") : p.org.name} took <b>{money(last.sales)}</b>, {Math.abs(vsBudget).toFixed(1)}% {vsBudget >= 0 ? "ahead of" : "behind"} budget
              {s.length > 1 ? `, with ${ahead} of ${s.length} sites on or above plan` : ""}.{" "}
              {due.length ? <>{due.length === 1 ? "One thing needs" : `${due.length} things need`} you before the November close starts on {day(close.startsOn)}.</> : <>Nothing is waiting on you.</>}
            </p>
          ) : (
            <p className="lede">{due.length ? <>{due.length === 1 ? "One thing needs" : `${due.length} things need`} you this week.</> : "Nothing is waiting on you."}</p>
          )}
        </div>
      </section>

      <div className="wrap one">
        {closed && <div className="note warn">That area is not part of your role. Your owner can widen access in People and access.</div>}

        {perf.source.error && <div className="note bad">WS Insights is connected but could not be read: {perf.source.error} Performance figures are hidden until it answers.</div>}
        {user.caps.has("performance") && hasTrend && (
          <div className="tiles">
            <Tile label="Sales last week" value={compact(last.sales)} spark={t.map((w) => w.sales)} d={delta(last.sales, prev.sales)} words="on the week before" />
            <Tile label="Gross profit" value={pct(wavg("gpPct"))} d={wavg("gpPct") - GP_BUDGET} words={`points on the ${pct(GP_BUDGET)} budget`} points />
            <Tile label="Labour" value={pct(wavg("labourPct"))} d={wavg("labourPct") - 29.5} words="points on the 29.5% target" points invert />
            {user.caps.has("books") ? (
              <Tile label="Cash in bank" value={compact(cash)} spark={p.books.cashTrend.map((c) => c.balance)} d={delta(cash, p.books.cashTrend[p.books.cashTrend.length - 5].balance)} words="on four weeks ago" cls="s2" />
            ) : (
              <Tile label="Covers last week" value={sum("covers").toLocaleString("en-GB")} note={`${money(Math.round(sum("sales") / Math.max(1, sum("covers"))), { dp: 2 })} average spend per head`} />
            )}
          </div>
        )}

        <div className="home-grid" style={user.caps.has("performance") ? undefined : { marginTop: 22 }}>
          <div>
            <Panel title="Needs you" sub="Across payroll, bills, the books and tax, most urgent first" pad={false}
              right={acts.length ? <span className="pill Atrisk">{acts.length} waiting</span> : <span className="pill Done">All clear</span>}>
              {acts.length ? (
                <ul className="acts">
                  {acts.slice(0, SHOW).map((a) => (
                    <li key={a.id}>
                      <Link href={a.href} className={"act " + a.urgency}>
                        <span className="ic"><Icon name={ICON[a.product]} /></span>
                        <span style={{ minWidth: 0 }}><div className="t">{a.title}</div><div className="s">{a.detail}</div></span>
                        <span className="r">
                          <div className="amt">{a.amount !== null ? money(a.amount) : ""}</div>
                          <div className={"due" + (a.due && daysUntil(a.due, TODAY) <= 2 ? " hot" : "")}>{dueWords(a.due, TODAY)}</div>
                        </span>
                        <span className="go" aria-hidden="true">›</span>
                      </Link>
                    </li>
                  ))}
                  {acts.length > SHOW && (
                    <li>
                      <details className="more-acts">
                        <summary>{acts.length - SHOW} more, less urgent</summary>
                        <ul className="acts">
                          {acts.slice(SHOW).map((a) => (
                            <li key={a.id}>
                              <Link href={a.href} className={"act " + a.urgency}>
                                <span className="ic"><Icon name={ICON[a.product]} /></span>
                                <span style={{ minWidth: 0 }}><div className="t">{a.title}</div><div className="s">{a.detail}</div></span>
                                <span className="r"><div className="amt">{a.amount !== null ? money(a.amount) : ""}</div><div className="due">{dueWords(a.due, TODAY)}</div></span>
                                <span className="go" aria-hidden="true">›</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  )}
                </ul>
              ) : (
                <div className="allclear"><b>Nothing is waiting on you.</b>We will tell you here the moment something is.</div>
              )}
            </Panel>

            {user.caps.has("performance") && hasTrend && (
              <Panel title="Weekly sales" sub={`Twelve weeks to ${date(perf.weekEnding)}${user.sites ? "" : ", all sites"}`} right={<From source={perf.source} />}>
                <LineChart labels={labels} series={[
                  { key: "a", label: "Sales", values: t.map((w) => w.sales), cls: "s0" },
                  { key: "b", label: "Budget", values: t.map((w) => w.budget), cls: "ghost" },
                  { key: "c", label: "Last year", values: t.map((w) => w.lastYear), cls: "s3" },
                ]} />
                <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}>
                  <span className="cap" style={{ margin: 0 }}>{perf.commentary[0]}</span>
                  <span className="spacer" />
                  <More href="/performance">Full performance</More>
                </div>
              </Panel>
            )}
          </div>

          <div>
            {user.caps.has("books") && (
              <Panel title={`The ${close.period} close`} sub={`Your pack on day ${close.lastPackDay}, ${date(addWorkingDays(close.startsOn, close.lastPackDay - 1), false)}`} right={<From source={p.books.source} />}>
                <div className="close-days">
                  <div className={"cday" + (close.day === 0 ? " on" : "")}><div className="k">Now</div><div className="v">Prepare</div></div>
                  {[1, 2, 3].map((d) => (
                    <div key={d} className={"cday" + (close.day === d ? " on" : "")}><div className="k">Day {d}</div><div className="v">{shortDate(addWorkingDays(close.startsOn, d - 1))}</div></div>
                  ))}
                </div>
                <ul className="steps">
                  {close.steps.map((st) => (
                    <li key={st.label} className={"step " + st.state}>
                      <span className="m">{st.state === "done" ? "✓" : ""}</span>
                      <span><div className="t">{st.label}</div><div className="o">{st.owner}{st.note ? <> · {st.state === "waiting" ? <b>{st.note}</b> : st.note}</> : null}</div></span>
                    </li>
                  ))}
                </ul>
                <div className="cap" style={{ marginTop: 10, marginBottom: 0 }}>{done} of {close.steps.length} done. Books locked through {date(p.books.lockedThrough)}.</div>
              </Panel>
            )}

            {p.tax.deadlines.length > 0 && (
              <Panel title="Coming up" sub="Filing and payment dates we are holding for you">
                <ul className="tl">
                  {p.tax.deadlines.filter((d) => d.state !== "paid").sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5).map((d) => (
                    <li key={d.id}>
                      <span className="dt">{monthShort(d.due)}<b>{dayNum(d.due)}</b></span>
                      <span className={"pt" + (d.state === "ready_to_sign" ? " hot" : d.state === "filed" ? " ok" : "")} />
                      <span className="lb">{d.label}<span>{d.state === "ready_to_sign" ? "Ready for your signature" : d.state === "filed" ? "Filed" : d.state === "prepared" ? `Prepared by ${d.owner}` : `${d.owner} is on it`}</span></span>
                      <span className="num" style={{ fontWeight: 700, color: "var(--navy)", fontSize: 13 }}>{d.amount !== null ? money(d.amount) : ""}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel title="Your team at Williams, Stanley & Co" sub="Real people who know your business" right={<More href="/requests">Message</More>}>
              <div className="team">
                {p.org.team.map((m) => (
                  <div className="person" key={m.email}><span className="av">{m.initials}</span><span><div className="nm">{m.name}</div><div className="rl">{m.role}</div></span></div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

function Tile({ label, value, spark, d, words, points, invert, cls = "s0", note }: {
  label: string; value: string; spark?: number[]; d?: number; words?: string; points?: boolean; invert?: boolean; cls?: string; note?: string;
}) {
  if (d === undefined) return <div className="tile rise"><div className="l">{label}</div><div className="n">{value}</div><div className="d flat">{note}</div></div>;
  const good = invert ? d <= 0 : d >= 0;
  return (
    <div className="tile rise">
      <div className="l">{label}</div>
      <div className="n">{value}</div>
      <div className={"d " + (Math.abs(d) < 0.05 ? "flat" : good ? "good" : "bad")}>
        {points ? `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toFixed(1)}` : signed(d)} {words}
      </div>
      {spark && <Spark values={spark} cls={cls} />}
    </div>
  );
}

function addWorkingDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  let left = n;
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0) left--; }
  return d.toISOString().slice(0, 10);
}
const shortDate = (iso: string) => `${dayNum(iso)} ${monthShort(iso)}`;
