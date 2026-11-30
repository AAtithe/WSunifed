import { Shell, type Jump, type NavItem } from "@/components/Shell";
import { requireUser } from "@/server/auth";
import { ROLE_LABEL } from "@/server/directory";
import { actionsFor, getPortal } from "@/server/portal";
import { isLive } from "@/server/portal/products";
import { initials } from "@/lib/format";

export default async function OneLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const p = await getPortal(user);
  const c = user.caps;
  const pendingBills = p.bills.items.filter((b) => b.status === "pending").length;
  const pendingPay = p.payroll.runs.filter((r) => r.status === "pending").length + p.payroll.tronc.filter((t) => t.status === "draft").length;
  const toSign = p.documents.filter((d) => d.needsSignature).length;

  const nav: NavItem[] = [
    { href: "/", label: "Today", icon: "home", group: "Overview", badge: actionsFor(user, p).length || undefined },
    ...(c.has("performance") ? [{ href: "/performance", label: "Performance", icon: "chart", group: "Overview" }] : []),
    ...(c.has("payroll") ? [{ href: "/payroll", label: "Payroll", icon: "pay", group: "Run the business", badge: c.has("payroll.approve") ? pendingPay || undefined : undefined }] : []),
    ...(c.has("bills") ? [{ href: "/bills", label: "Bills", icon: "bills", group: "Run the business", badge: c.has("bills.approve") ? pendingBills || undefined : undefined }] : []),
    ...(c.has("books") ? [{ href: "/books", label: "Books and close", icon: "books", group: "Run the business" }] : []),
    ...(c.has("tax") ? [{ href: "/tax", label: "Tax and deadlines", icon: "tax", group: "Run the business" }] : []),
    ...(c.has("documents") ? [{ href: "/documents", label: "Documents", icon: "docs", group: "Your firm", badge: toSign || undefined }] : []),
    ...(c.has("requests") ? [{ href: "/requests", label: "Messages", icon: "chat", group: "Your firm", badge: p.threads.filter((t) => t.status === "waiting_on_you").length || undefined }] : []),
    { href: "/settings", label: "People and access", icon: "team", group: "Your firm" },
  ];

  const jumps: Jump[] = [
    ...nav.map((n) => ({ label: n.label, href: n.href, group: "Go to" })),
    ...actionsFor(user, p).map((a) => ({ label: a.title, href: a.href, group: "Needs you" })),
    ...p.bills.items.map((b) => ({ label: `${b.supplier} ${b.number}`, href: "/bills#" + b.id, group: "Bill" })),
    ...p.org.sites.map((s) => ({ label: `${s.name} performance`, href: "/performance?site=" + s.id, group: "Site" })),
    ...p.documents.map((d) => ({ label: d.title, href: "/documents", group: "Document" })),
    ...p.threads.map((t) => ({ label: t.subject, href: "/requests#" + t.id, group: "Message" })),
    ...p.org.team.map((t) => ({ label: `${t.name}, ${t.role}`, href: "/requests", group: "Your team" })),
  ].filter((j) => nav.some((n) => n.href === j.href.split(/[?#]/)[0]));

  const demo = !(["insights", "teampay", "autoap", "signal"] as const).some(isLive);
  const siteWords = user.sites ? p.org.sites.map((s) => s.name).join(", ") : `${p.org.sites.length} sites`;

  return (
    <Shell nav={nav} jumps={jumps} org={p.org.name} sites={siteWords} demo={demo}
      user={{ name: user.name, initials: initials(user.name), role: user.side === "WS" ? "Viewing as the client" : ROLE_LABEL[user.role], side: user.side }}>
      {children}
    </Shell>
  );
}
