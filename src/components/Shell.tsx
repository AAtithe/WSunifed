"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "./Icon";
import { AskBox } from "./AskBox";
import { switchOrg } from "@/app/(one)/actions";

export interface NavItem { href: string; label: string; icon: string; badge?: number; group: string; product?: string }
export interface Jump { label: string; href: string; group: string }

export function Shell({ nav, jumps, org, orgId, orgs, sites, user, demo, children }: {
  nav: NavItem[]; jumps: Jump[]; org: string; orgId: string; orgs: { id: string; name: string; role: string }[]; sites: string; demo: boolean;
  user: { name: string; initials: string; role: string; side: "CLIENT" | "WS" }; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [orgMenu, setOrgMenu] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => { setToast((e as CustomEvent).detail); clearTimeout(t); t = setTimeout(() => setToast(null), 4200); };
    window.addEventListener("ws-flash", on);
    return () => { window.removeEventListener("ws-flash", on); clearTimeout(t); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); }
      if (e.key === "Escape") { setPalette(false); setOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => setOpen(false), [path]);

  const current = nav.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
  const groups = [...new Set(nav.map((n) => n.group))];

  return (
    <div className="shell">
      {open && <div className="side-scrim" onClick={() => setOpen(false)} />}
      <aside className={"side" + (open ? " open" : "")} aria-label="Main">
        <div className="side-brand">
          <img src="/brand/ws-monogram-reversed.svg" alt="Williams, Stanley & Co" />
          <span className="one">One</span>
        </div>
        <div className="org-wrap">
          <button className="org" onClick={() => orgs.length > 1 && setOrgMenu((v) => !v)} aria-expanded={orgMenu} aria-label={orgs.length > 1 ? "Switch group" : org} disabled={orgs.length < 2}>
            <div className="av">{org.split(/\s+/).filter((w) => /[A-Z]/.test(w[0])).map((w) => w[0]).slice(0, 2).join("")}</div>
            <div style={{ minWidth: 0, textAlign: "left" }}>
              <div className="nm">{org}</div>
              <div className="sb">{sites}{orgs.length > 1 ? ` · ${orgs.length} groups` : ""}</div>
            </div>
            {orgs.length > 1 && <Icon name="switch" className="sw" />}
          </button>
          {orgMenu && (
            <div className="org-menu" role="menu">
              {orgs.map((o) => (
                <button key={o.id} role="menuitem" className={o.id === orgId ? "on" : ""} onClick={async () => { setOrgMenu(false); if (o.id !== orgId) { await switchOrg(o.id); router.refresh(); router.push("/"); } }}>
                  <b>{o.name}</b><span>{o.role}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <nav className="nav">
          {groups.map((g) => (
            <div key={g}>
              <div className="nav-h">{g}</div>
              {nav.filter((n) => n.group === g).map((n) => (
                <Link key={n.href} href={n.href} className={current?.href === n.href ? "on" : ""} aria-current={current?.href === n.href ? "page" : undefined}>
                  <Icon name={n.icon} />
                  <span>{n.label}</span>
                  {n.badge ? <span className="badge" aria-label={`${n.badge} waiting`}>{n.badge}</span> : null}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <b>{user.name}</b><br />{user.role}{user.side === "WS" ? " · Williams, Stanley & Co" : ""}
          <div style={{ marginTop: 8 }}><a href="/logout" style={{ color: "var(--coral)", textDecoration: "none", fontWeight: 600 }}>Sign out</a></div>
        </div>
      </aside>

      <div className="main">
        <div className="topbar one">
          <button className="iconbtn menu-toggle" onClick={() => setOpen(true)} aria-label="Open the menu"><Icon name="menu" /></button>
          <div className="crumb"><span className="org-n">{org} <span aria-hidden="true">/</span> </span><b>{current?.label ?? "Today"}</b></div>
          <div className="tb-spacer" />
          {nav.some((n) => n.href === "/ask") && <span className="askbox-wrap"><AskBox /></span>}
          <button className="search" onClick={() => setPalette(true)} aria-label="Search and jump to">
            <Icon name="search" /><span className="lbl">Search, or jump to</span><span className="kbd">Ctrl K</span>
          </button>
          <Link href="/alerts" className="iconbtn" aria-label="Alerts"><Icon name="bell" />{nav.find((n) => n.href === "/alerts")?.badge ? <span className="dot" /> : null}</Link>
          <a className="acctbtn" href="/security"><span className="acctav">{user.initials}</span><span className="acctname">{user.name.split(" ")[0]}</span></a>
        </div>
        {demo && <div className="demo-band">Demonstration figures. Each area switches to your live numbers when its product is connected.</div>}
        {children}
      </div>

      <div id="flash" className={toast ? "show " + (toast.ok ? "ok" : "err") : ""} role="status" aria-live="polite">{toast?.text}</div>
      {palette && <Palette jumps={jumps} onClose={() => setPalette(false)} go={(h) => { setPalette(false); router.push(h); }} />}
    </div>
  );
}

function Palette({ jumps, onClose, go }: { jumps: Jump[]; onClose: () => void; go: (href: string) => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return jumps.filter((j) => words.every((w) => (j.label + " " + j.group).toLowerCase().includes(w))).slice(0, 12);
  }, [q, jumps]);
  useEffect(() => setI(0), [q]);
  return (
    <div className="k-bg" onClick={onClose}>
      <div className="kp" role="dialog" aria-label="Search" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="Approve payroll, VAT return, Bath labour..." value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((n) => Math.min(hits.length - 1, n + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((n) => Math.max(0, n - 1)); }
            if (e.key === "Enter" && hits[i]) go(hits[i].href);
          }} />
        <ul>
          {hits.map((h, n) => (
            <li key={h.label + h.href} className={n === i ? "on" : ""} onMouseEnter={() => setI(n)} onClick={() => go(h.href)}>
              <b>{h.label}</b><span className="g">{h.group}</span>
            </li>
          ))}
          {!hits.length && <li>Nothing matches. Try a supplier, a site or a product.</li>}
        </ul>
        <div className="foot"><span>Up and down to move</span><span>Enter to open</span><span>Esc to close</span></div>
      </div>
    </div>
  );
}
