import Link from "next/link";
import type { Source } from "@/server/portal/types";
import { PRODUCTS } from "@/server/portal/products";
import { Icon } from "./Icon";

// The ledger-ruled motif behind the navy bands: faint horizontal rules and one
// rising line, the shape of a business getting better week by week.
export function Lines({ className = "lines" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 240" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <line key={i} x1="0" x2="600" y1={20 + i * 26} y2={20 + i * 26} stroke="var(--wsblue)" strokeWidth=".6" />)}
      <path d="M0,200 C80,190 120,150 190,160 S300,110 360,120 S470,60 600,40" fill="none" stroke="var(--coral)" strokeWidth="2.4" />
      <path d="M0,215 C90,205 150,185 220,182 S330,150 400,148 S500,110 600,96" fill="none" stroke="var(--wsblue)" strokeWidth="1.4" strokeDasharray="5 5" />
    </svg>
  );
}

export function From({ source }: { source: Source }) {
  return <span className={"from" + (source.live ? " live" : "")} title={source.live ? "Live" : "Demonstration figures"}>{PRODUCTS[source.product].name}</span>;
}

export function PageHead({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="page-h">
      <div className="in">
        <div className="ttl"><h1>{title}</h1><div className="sub">{sub}</div></div>
        {children}
      </div>
    </div>
  );
}

export function OpenIn({ product, path = "" }: { product: keyof typeof PRODUCTS; path?: string }) {
  return (
    <a className="btn ghost" href={PRODUCTS[product].openUrl + path} target="_blank" rel="noreferrer">
      Open {PRODUCTS[product].name}
    </a>
  );
}

export function Panel({ title, sub, right, children, id, pad = true }: { title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode; id?: string; pad?: boolean }) {
  return (
    <section className="panel rise" id={id}>
      <div className="panel-h"><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><div className="sp" />{right}</div>
      {pad ? <div className="panel-b">{children}</div> : children}
    </section>
  );
}

export function More({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="linkbtn" style={{ textDecoration: "none", fontWeight: 600 }}>{children} <span aria-hidden="true">→</span></Link>;
}

export { Icon };
