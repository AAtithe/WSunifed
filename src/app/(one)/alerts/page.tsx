import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import "./alerts.css";
import { PageHead, Panel } from "@/components/Bits";
import { getCurrentUser, requireUser } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { PRODUCTS } from "@/server/portal/products";
import { store } from "@/server/store";
import { alertsFor } from "@/server/features/alerts";
import { loadThresholds } from "@/server/features/cash";
import { parseThresholds } from "@/server/features/alerts-engine";
import { date } from "@/lib/format";

export const metadata = { title: "Alerts" };

// Acknowledging hides an alert for the whole group until its figure moves; the record says who.
async function acknowledge(form: FormData) {
  "use server";
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.side === "WS") redirect("/alerts?error=" + encodeURIComponent("Staff see the client's alerts here; acknowledging them is the client's."));
  const id = String(form.get("id") ?? "");
  const p = await getPortal(user);
  const a = (await alertsFor(user, p)).alerts.find((x) => x.id === id);
  if (!a) redirect("/alerts");
  await store().append({ orgId: user.orgId, kind: "alert.ack", key: a.id, data: { fingerprint: a.fingerprint, title: a.title }, actor: { email: user.email, name: user.name } });
  revalidatePath("/", "layout");
  redirect("/alerts");
}

async function saveThresholds(form: FormData) {
  "use server";
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.caps.has("alerts.manage") || user.side === "WS") redirect("/alerts?error=" + encodeURIComponent("Your role cannot change the alert limits."));
  await store().setSetting(user.orgId, "alerts.thresholds", parseThresholds(form), { email: user.email, name: user.name });
  revalidatePath("/", "layout");
  redirect("/alerts?saved=1#settings");
}

export default async function Alerts({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await requireUser();
  const p = await getPortal(user);
  const { saved, error } = await searchParams;
  const { alerts, feedError } = await alertsFor(user, p);
  const open = alerts.filter((a) => !a.acknowledged), seen = alerts.filter((a) => a.acknowledged);
  const t = await loadThresholds(user.orgId);
  const canEdit = user.caps.has("alerts.manage") && user.side !== "WS";
  const serious = open.filter((a) => a.severity === "serious").length;

  return (
    <>
      <PageHead title="Alerts" sub="The limits your group set, checked against every product as the figures arrive" />
      <div className="wrap one">
        {error && <div className="note bad">{error}</div>}
        {feedError && <div className="note warn">{feedError}</div>}
        <div className="kpis rise">
          <div className={"kpi " + (serious ? "alert" : "good")}><span className="n">{serious}</span><span className="l">Serious</span></div>
          <div className={"kpi " + (open.length - serious ? "warn" : "good")}><span className="n">{open.length - serious}</span><span className="l">Warnings</span></div>
          <div className="kpi none"><span className="n">{seen.length}</span><span className="l">Acknowledged</span><span className="s">until the figure moves</span></div>
        </div>

        <Panel title="Open alerts" sub="Most serious first. Acknowledge one and it stays quiet until its figure changes." pad={false}>
          {open.length ? <ul className="alist">{open.map((a) => <Row key={a.id} a={a} ack />)}</ul>
            : <div className="allclear"><b>Nothing is outside your limits.</b>WS One checks again every time a product sends new figures.</div>}
        </Panel>

        {seen.length > 0 && (
          <Panel title="Acknowledged" pad={false}>
            <ul className="alist">{seen.map((a) => <Row key={a.id} a={a} />)}</ul>
          </Panel>
        )}

        <Panel title="Your limits" sub={canEdit ? "Changes are recorded against your name and apply to everyone in the group" : "Your owner or finance director sets these"} id="settings">
          {saved && <div className="msg ok" style={{ marginTop: 0, marginBottom: 10 }}>Saved. The alerts above use the new limits.</div>}
          <form action={saveThresholds}>
            <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }}>
              <div className="thresholds">
                <label>Labour, most as a share of sales (%)<input name="labourMaxPct" type="number" step="0.1" defaultValue={t.labourMaxPct} /></label>
                <label>Gross profit, least (%)<input name="gpMinPct" type="number" step="0.1" defaultValue={t.gpMinPct} /></label>
                <label>Sales against budget, furthest behind (%)<input name="salesVsBudgetMinPct" type="number" step="0.5" defaultValue={t.salesVsBudgetMinPct} /><span className="hint">-5 warns when a site is more than 5% behind</span></label>
                <label>Cash floor (£)<input name="cashFloor" inputMode="numeric" defaultValue={String(Math.round(t.cashFloor / 100))} /><span className="hint">The cash forecast draws this line</span></label>
                <label>Supplier price rise, most (%)<input name="priceRiseMaxPct" type="number" step="0.5" defaultValue={t.priceRiseMaxPct} /></label>
                <label>Warn of deadlines this many days ahead<input name="deadlineDays" type="number" defaultValue={t.deadlineDays} /></label>
                <label className="tick"><input type="checkbox" name="bankDetailChanges" defaultChecked={t.bankDetailChanges} /> A supplier&apos;s bank details change</label>
                <label className="tick"><input type="checkbox" name="bankFeeds" defaultChecked={t.bankFeeds} /> A bank feed stops or needs renewing</label>
              </div>
              {canEdit && <div className="mactions"><button className="btn primary">Save limits</button><span className="cap" style={{ margin: 0 }}>Recorded in People and access</span></div>}
            </fieldset>
          </form>
        </Panel>
      </div>
    </>
  );
}

function Row({ a, ack = false }: { a: Awaited<ReturnType<typeof alertsFor>>["alerts"][number]; ack?: boolean }) {
  return (
    <li className={"alert-row" + (a.acknowledged ? " acked" : "")} id={a.id}>
      <span className={"pill sev " + (a.severity === "serious" ? "Serious" : "Warning")}>{a.severity === "serious" ? "Serious" : "Warning"}</span>
      <div style={{ minWidth: 0 }}>
        <div className="t"><Link href={a.href}>{a.title}</Link></div>
        <div className="s">{a.detail}</div>
        <div className="m">From {PRODUCTS[a.product].name}{a.acknowledged ? ` · acknowledged by ${a.acknowledged.by} on ${date(a.acknowledged.at)}` : ""}</div>
      </div>
      <div className="r">
        <Link className="btn small" href={a.href}>Look</Link>
        {ack && (
          <form action={acknowledge}><input type="hidden" name="id" value={a.id} /><button className="btn small">Acknowledge</button></form>
        )}
      </div>
    </li>
  );
}
