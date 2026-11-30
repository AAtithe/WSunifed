import { PageHead, Panel } from "@/components/Bits";
import { requireUser } from "@/server/auth";
import { capsFor, demoPeople, ROLE_LABEL, type Role } from "@/server/directory";
import { getPortal } from "@/server/portal";
import { isLive, PRODUCTS } from "@/server/portal/products";
import { initials } from "@/lib/format";

export const metadata = { title: "People and access" };

const AREAS: [string, string][] = [["performance", "Performance"], ["payroll", "Payroll"], ["payroll.approve", "Approve pay"], ["bills", "Bills"], ["bills.approve", "Approve bills"], ["books", "Books"], ["tax", "Tax"], ["tax.sign", "Sign returns"]];

export default async function Settings() {
  const user = await requireUser();
  const p = await getPortal(user);
  const people = demoPeople().filter((x) => x.orgId === user.orgId);
  const roles = Object.keys(ROLE_LABEL) as Role[];
  return (
    <>
      <PageHead title="People and access" sub="One sign-in for everyone in your group. The role decides what each person sees and can approve." />
      <div className="wrap one">
        <Panel title="Your people" sub={user.caps.has("people.manage") ? "Ask your client director to add or change someone" : "Your owner manages access"} pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Person</th><th>Role</th><th>Sees</th></tr></thead>
            <tbody>{people.map((x) => (
              <tr key={x.email}><td><div style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="acctav">{initials(x.name)}</span><span><b style={{ color: "var(--navy)" }}>{x.name}</b><div className="cap" style={{ margin: 0 }}>{x.email}</div></span></div></td>
                <td>{ROLE_LABEL[x.role]}</td><td>{x.sites ? x.sites.map((s) => p.org.sites.find((y) => y.id === s)?.name ?? s).join(", ") + " only" : "Every site"}</td></tr>
            ))}</tbody>
          </table></div>
        </Panel>

        <Panel title="What each role can do" pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Role</th>{AREAS.map(([, l]) => <th key={l} style={{ textAlign: "center" }}>{l}</th>)}</tr></thead>
            <tbody>{roles.map((r) => { const c = capsFor(r); return (
              <tr key={r}><td><b>{ROLE_LABEL[r]}</b></td>{AREAS.map(([k]) => <td key={k} style={{ textAlign: "center" }}>{c.has(k as never) ? <span className="mark yes" aria-label="Yes">✓</span> : <span className="mark unk" aria-label="No">–</span>}</td>)}</tr>
            ); })}</tbody>
          </table></div>
        </Panel>

        <Panel title="Connected products" sub="WS One reads each product as you and shows where every figure came from" pad={false}>
          <table>
            <thead><tr><th>Product</th><th>What it does for you</th><th>Status</th></tr></thead>
            <tbody>{Object.values(PRODUCTS).filter((x) => x.key !== "wsop").map((x) => (
              <tr key={x.key}><td><b>{x.name}</b></td><td>{x.does}</td><td>{isLive(x.key) ? <span className="pill Ontrack">Live</span> : <span className="pill Unscheduled">Demonstration figures</span>}</td></tr>
            ))}</tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
