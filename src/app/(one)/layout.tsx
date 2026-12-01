import { Shell, type Jump, type NavItem } from "@/components/Shell";
import { requireUser } from "@/server/auth";
import { ROLE_LABEL } from "@/server/directory";
import { actionsFor, getPortal } from "@/server/portal";
import { isLive } from "@/server/portal/products";
import { featureActions, featureBadges, featureJumps, MODULES } from "@/server/features/registry";
import { initials } from "@/lib/format";

export default async function OneLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const p = await getPortal(user);
  const c = user.caps;
  const [fActs, badges, fJumps] = await Promise.all([featureActions(user, p), featureBadges(user, p), featureJumps(user, p)]);
  const acts = [...actionsFor(user, p), ...fActs];
  const core: Record<string, number> = {
    "/": acts.length,
    "/payroll": c.has("payroll.approve") ? p.payroll.runs.filter((r) => r.status === "pending").length + p.payroll.tronc.filter((t) => t.status === "draft").length : 0,
    "/bills": c.has("bills.approve") ? p.bills.items.filter((b) => b.status === "pending").length : 0,
    "/documents": p.documents.filter((d) => d.needsSignature).length,
  };

  const nav: NavItem[] = MODULES.filter((m) => !m.cap || c.has(m.cap)).map((m) => ({
    href: m.href, label: m.label, icon: m.icon, group: m.group,
    badge: (core[m.href] ?? 0) + (m.feature ? badges[m.feature] ?? 0 : 0) || undefined,
  }));

  const jumps: Jump[] = [
    ...nav.map((n) => ({ label: n.label, href: n.href, group: "Go to" })),
    ...acts.map((a) => ({ label: a.title, href: a.href, group: "Needs you" })),
    ...p.bills.items.map((b) => ({ label: `${b.supplier} ${b.number}`, href: "/bills#" + b.id, group: "Bill" })),
    ...p.org.sites.map((s) => ({ label: `${s.name} performance`, href: "/performance?site=" + s.id, group: "Site" })),
    ...p.documents.map((d) => ({ label: d.title, href: "/documents", group: "Document" })),
    ...p.threads.map((t) => ({ label: t.subject, href: "/requests#" + t.id, group: "Message" })),
    ...p.org.team.map((t) => ({ label: `${t.name}, ${t.role}`, href: "/requests", group: "Your team" })),
    ...fJumps,
    ...user.orgs.filter((o) => o.id !== user.orgId).map((o) => ({ label: `Switch to ${o.name}`, href: "/switch/" + o.id, group: "Group" })),
  ].filter((j) => j.href.startsWith("/switch/") || nav.some((n) => n.href === j.href.split(/[?#]/)[0]));

  const demo = !(["insights", "teampay", "autoap", "signal"] as const).some(isLive);
  const siteWords = user.sites ? p.org.sites.map((s) => s.name).join(", ") : `${p.org.sites.length} sites`;

  return (
    <Shell nav={nav} jumps={jumps} org={p.org.name} orgId={user.orgId} orgs={user.orgs.map((o) => ({ id: o.id, name: o.name, role: ROLE_LABEL[o.role] }))} sites={siteWords} demo={demo}
      user={{ name: user.name, initials: initials(user.name), role: user.side === "WS" ? "Viewing as the client" : ROLE_LABEL[user.role], side: user.side }}>
      {children}
    </Shell>
  );
}
