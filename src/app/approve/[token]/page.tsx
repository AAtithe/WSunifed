import { redirect } from "next/navigation";
import { mfaRequired, refuseDecision } from "@/server/auth";
import type { Capability } from "@/server/directory";
import { decisionsFor, getPortal, recordDecision } from "@/server/portal";
import { isLive } from "@/server/portal/products";
import { store } from "@/server/store";
import { readApproveToken, userFor } from "@/server/features/briefing-email";
import { date, day, money } from "@/lib/format";

export const metadata = { title: "Approve", robots: { index: false, follow: false } };

const NEEDS: Record<string, { cap: Capability; product: "teampay" }> = { payrun: { cap: "payroll.approve", product: "teampay" }, tronc: { cap: "payroll.approve", product: "teampay" } };

// What a briefing link would approve, read again from the person's figures now, not from
// the email: an item already decided, or no longer theirs, is refused.
async function inspect(token: string) {
  const c = readApproveToken(token);
  if (!c) return { error: "This link has expired or is not one WS One made. Open WS One to approve instead." } as const;
  const user = userFor(c.email, c.org);
  if (!user) return { error: "Your access to this group has changed. Open WS One to see what is waiting." } as const;
  const [kind, id] = c.target.split(":");
  const rule = NEEDS[kind];
  const refusal = refuseDecision(user, rule.cap);
  if (refusal) return { error: refusal } as const;
  if (mfaRequired()) return { signin: `/login?next=${encodeURIComponent(kind === "tronc" ? "/payroll#tronc" : "/payroll")}`, user } as const;
  if (isLive(rule.product)) return { signin: "/login?next=/payroll", user } as const;
  const p = await getPortal(user);
  const decided = await decisionsFor(user.orgId);
  if (decided.has(c.target)) return { error: "This has already been decided." } as const;
  if (kind === "payrun") {
    const r = p.payroll.runs.find((x) => x.id === id && x.status === "pending");
    if (!r) return { error: "That pay run is no longer waiting for approval." } as const;
    return { claims: c, user, title: `${r.label} payroll for ${p.org.name}`, rows: [["People", String(r.employees)], ["Net pay", money(r.net)], ["Gross", money(r.gross)], ["Total cost to you", money(r.employerCost)], ["Paid", `${day(r.payDate)} ${date(r.payDate)}`]] } as const;
  }
  const t = p.payroll.tronc.find((x) => x.id === id && x.status === "draft");
  if (!t) return { error: "That tronc distribution is no longer waiting for approval." } as const;
  return { claims: c, user, title: `${t.period} tronc for ${p.org.name}`, rows: [["Pot", money(t.pot)], ["People sharing it", String(t.members)], ["Per point", money(t.perPoint, { dp: 2 })]] } as const;
}

async function confirm(form: FormData) {
  "use server";
  const token = String(form.get("token") ?? "");
  const r = await inspect(token);
  if (!("claims" in r) || !r.claims) redirect(`/approve/${encodeURIComponent(token)}`);
  if (!(await store().spend("approve:" + r.claims.ref, r.claims.exp))) redirect(`/approve/${encodeURIComponent(token)}?done=used`);
  await recordDecision(r.user.orgId, r.claims.target, "approved", { email: r.user.email, name: r.user.name }, "Approved from the Monday briefing");
  redirect(`/approve/${encodeURIComponent(token)}?done=1`);
}

export default async function Approve({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  const r = done ? null : await inspect(token);
  return (
    <main className="signin" style={{ gridTemplateColumns: "1fr" }}>
      <section className="si-form" style={{ alignItems: "center" }}>
        <div className="in">
          <img className="mono-mark" src="/brand/ws-monogram.svg" alt="Williams, Stanley & Co" />
          {done === "1" ? (
            <><h2>Approved</h2><p className="lead">Thank you. It is recorded against your name, and the payroll team can see it.</p><a className="btn big" href="/">Open WS One</a></>
          ) : done === "used" ? (
            <><h2>Already used</h2><p className="lead">This link has been used. Open WS One to see where things stand.</p><a className="btn big" href="/">Open WS One</a></>
          ) : r && "error" in r ? (
            <><h2>This link cannot be used</h2><p className="lead">{r.error}</p><a className="btn big" href="/">Open WS One</a></>
          ) : r && "signin" in r ? (
            <><h2>Sign in to approve</h2><p className="lead">Approvals need your authenticator code, so this one is made inside WS One.</p><a className="btn primary big" href={r.signin}>Sign in</a></>
          ) : r && "claims" in r ? (
            <>
              <h2>Approve {r.title}?</h2>
              <p className="lead">Check the figures. Nothing happens until you press Approve.</p>
              <table style={{ marginBottom: 18 }}><tbody>{r.rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="n"><b>{v}</b></td></tr>)}</tbody></table>
              <form action={confirm}>
                <input type="hidden" name="token" value={token} />
                <button className="btn primary big">Approve</button>
              </form>
              <p className="fine">Approving as {r.user.name}. Not right? Do nothing, and open WS One to send it back with a question.</p>
            </>
          ) : null}
        </div>
      </section>
    </main>
  );
}
