import { PageHead, Panel } from "@/components/Bits";
import { RangeChart } from "@/components/RangeChart";
import { requireCap } from "@/server/auth";
import { benchmarkConsent, getBenchmarks } from "@/server/features/benchmarks";
import { MIN_PEERS } from "@/server/features/benchmarks-data";
import { orgSpec } from "@/server/orgs";
import { getPortal } from "@/server/portal";
import { date } from "@/lib/format";
import { ConsentButtons } from "./ConsentButtons";

export const metadata = { title: "Benchmarks" };

const fmt = (v: number, unit: "pct" | "pence") => (unit === "pct" ? `${v.toFixed(1)}%` : "£" + Math.round(v / 100).toLocaleString("en-GB"));

export default async function BenchmarksPage() {
  const user = await requireCap("benchmarks");
  const p = await getPortal(user);
  const spec = orgSpec(user.orgId)!;
  const consent = await benchmarkConsent(user.orgId);
  const owner = user.caps.has("people.manage") && user.side === "CLIENT";
  const b = consent?.given ? await getBenchmarks(user, p) : null;

  return (
    <>
      <PageHead title="Benchmarks" sub={`${p.org.name} against similar groups: ${spec.kind.toLowerCase()}, anonymised`} />
      <div className="wrap one">
        {!consent?.given ? (
          <Panel title="Join the peer set to see how you compare" sub="Benchmarks are shared both ways: a group sees peers only once its own figures are in the set">
            <p style={{ marginTop: 0, lineHeight: 1.6, maxWidth: 760 }}>
              Williams, Stanley & Co keeps the books for many hospitality groups. With your consent, your weekly figures join an anonymised peer set, and you see where you sit on labour, gross profit, prime cost, spend a head, sales a site and EBITDA against groups of your kind and size.
            </p>
            <ul className="cap" style={{ lineHeight: 1.8, paddingLeft: 18 }}>
              <li>No group is named, and no single group&apos;s figure is ever shown: only ranges, quartiles and medians.</li>
              <li>A comparison needs at least {MIN_PEERS} groups in the set, or it is withheld.</li>
              <li>Your consent is recorded against your name and can be withdrawn at any time.</li>
            </ul>
            {consent && !consent.given && <p className="cap">{consent.by} chose not to join on {date(consent.at)}.</p>}
            {owner ? <ConsentButtons given={consent ? consent.given : null} /> : <div className="note">Only the owner can decide this. Ask them to open Benchmarks.</div>}
          </Panel>
        ) : !b ? (
          <div className="note">There are no weekly figures to compare yet.</div>
        ) : b.withheld ? (
          <div className="note warn">Fewer than {MIN_PEERS} groups of your kind are in the set, so the comparison is withheld to keep everyone anonymous.</div>
        ) : (
          <>
            <div className="note"><b>Compared with {b.peers} {b.kind} groups of 3 to 6 sites.</b> The band is the middle half of the peer set, the dark tick its median, and the coral dot is you. Last week&apos;s figures.</div>
            <div className="two">
              {b.rows.map((r) => (
                <Panel key={r.measure.key} title={r.measure.label} sub={r.measure.explain} right={<span className={"pill " + (r.better >= 50 ? "Ontrack" : "Atrisk")}>{r.band}</span>}>
                  <RangeChart r={{ label: r.measure.label, min: r.min, p25: r.p25, median: r.median, p75: r.p75, max: r.max, own: r.own, better: r.measure.better, unit: r.measure.unit, band: r.band }} />
                  <p className="cap" style={{ margin: "6px 0 0" }}>
                    You are at {fmt(r.own, r.measure.unit)} against a median of {fmt(r.median, r.measure.unit)}: better than {r.better}% of peers{r.measure.better === "lower" ? ", where lower is better" : ""}.
                  </p>
                </Panel>
              ))}
            </div>
            <Panel title="Your consent">
              <p style={{ marginTop: 0 }}>{consent.by} joined the peer set on {date(consent.at)}.</p>
              {owner && <ConsentButtons given={true} />}
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
