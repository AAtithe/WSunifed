import Link from "next/link";
import { PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { PRODUCTS } from "@/server/portal/products";
import { date } from "@/lib/format";

export const metadata = { title: "Documents" };

export default async function Documents() {
  const user = await requireCap("documents");
  const p = await getPortal(user);
  const sign = p.documents.filter((d) => d.needsSignature);
  return (
    <>
      <PageHead title="Documents" sub="Packs, returns, payroll records and letters from every product, in one library" />
      <div className="wrap one">
        {sign.length > 0 && <div className="note danger rise"><b>{sign.length} waiting for your signature.</b> {sign.map((d) => d.title).join(", ")}. <Link href="/tax">Review and sign</Link></div>}
        <Panel title="Library" sub={`${p.documents.length} documents`} pad={false}>
          <div className="tblwrap"><table>
            <thead><tr><th>Document</th><th>Kind</th><th>From</th><th>Date</th><th className="n">Size</th></tr></thead>
            <tbody>{[...p.documents].sort((a, b) => b.date.localeCompare(a.date)).map((d) => (
              <tr key={d.id}><td><b style={{ color: "var(--navy)" }}>{d.title}</b> {d.needsSignature && <span className="pill Atrisk">To sign</span>}</td><td><span className="tag">{d.kind}</span></td><td>{d.from}<div className="cap" style={{ margin: 0 }}>{PRODUCTS[d.product].name}</div></td><td>{date(d.date)}</td><td className="n">{d.size}</td></tr>
            ))}</tbody>
          </table></div>
        </Panel>
      </div>
    </>
  );
}
