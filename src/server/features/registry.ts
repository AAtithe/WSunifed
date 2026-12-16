import "server-only";
import type { CurrentUser } from "../auth";
import type { Capability } from "../directory";
import type { Action, Portal } from "../portal/types";
import type { Feature } from "./types";
import { feature as cash } from "./cash";
import { feature as ask } from "./ask";
import { feature as briefing } from "./briefing";
import { feature as alerts } from "./alerts";
import { feature as benchmarks } from "./benchmarks";
import { feature as pulse } from "./pulse";
import { feature as menu } from "./menu";
import { feature as yearend } from "./yearend";
import { feature as intake } from "./intake";
import { feature as budgets } from "./budgets";
import { feature as boardpack } from "./boardpack";
import { feature as projects } from "./projects";
import { feature as engagement } from "./engagement";
import { feature as messages } from "./messages";

export const FEATURES: Feature[] = [cash, ask, briefing, alerts, benchmarks, pulse, menu, yearend, intake, budgets, boardpack, projects, engagement, messages];

// The sidebar, in order. `feature` names whose badge the entry shows.
export interface ModuleEntry { href: string; label: string; icon: string; group: string; cap: Capability | null; feature?: string }

export const MODULES: ModuleEntry[] = [
  { href: "/", label: "Today", icon: "home", group: "Overview", cap: null },
  { href: "/ask", label: "Ask WS One", icon: "spark", group: "Overview", cap: "ask", feature: "ask" },
  { href: "/performance", label: "Performance", icon: "chart", group: "Overview", cap: "performance" },
  { href: "/pulse", label: "Daily pulse", icon: "pulse", group: "Overview", cap: "pulse", feature: "pulse" },
  { href: "/cash", label: "Cash forecast", icon: "cash", group: "Overview", cap: "cash", feature: "cash" },
  { href: "/payroll", label: "Payroll", icon: "pay", group: "Run the business", cap: "payroll" },
  { href: "/bills", label: "Bills", icon: "bills", group: "Run the business", cap: "bills", feature: "intake" },
  { href: "/menu", label: "Menu and margin", icon: "menu-dish", group: "Run the business", cap: "menu", feature: "menu" },
  { href: "/books", label: "Books and close", icon: "books", group: "Run the business", cap: "books" },
  { href: "/tax", label: "Tax and deadlines", icon: "tax", group: "Run the business", cap: "tax" },
  { href: "/budgets", label: "Budgets and forecasts", icon: "target", group: "Plan and report", cap: "budgets", feature: "budgets" },
  { href: "/projects", label: "New sites", icon: "build", group: "Plan and report", cap: "projects", feature: "projects" },
  { href: "/board-pack", label: "Board pack", icon: "present", group: "Plan and report", cap: "boardpack", feature: "boardpack" },
  { href: "/year-end", label: "Year end", icon: "sign", group: "Plan and report", cap: "yearend", feature: "yearend" },
  { href: "/benchmarks", label: "Benchmarks", icon: "compare", group: "Plan and report", cap: "benchmarks", feature: "benchmarks" },
  { href: "/alerts", label: "Alerts", icon: "bell", group: "Your firm", cap: null, feature: "alerts" },
  { href: "/briefing", label: "Monday briefing", icon: "docs", group: "Your firm", cap: null, feature: "briefing" },
  { href: "/documents", label: "Documents", icon: "docs", group: "Your firm", cap: "documents" },
  { href: "/requests", label: "Messages", icon: "chat", group: "Your firm", cap: "requests", feature: "messages" },
  { href: "/engagement", label: "Your engagement", icon: "handshake", group: "Your firm", cap: "engagement", feature: "engagement" },
  { href: "/settings", label: "People and access", icon: "team", group: "Your firm", cap: null },
  { href: "/security", label: "Security", icon: "lock", group: "Your firm", cap: null },
];

export const feature = (key: string) => FEATURES.find((f) => f.key === key);

export async function featureActions(user: CurrentUser, p: Portal): Promise<Action[]> {
  const all = await Promise.all(FEATURES.map((f) => f.actions?.(user, p) ?? Promise.resolve([])));
  return all.flat();
}

export async function featureBadges(user: CurrentUser, p: Portal): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await Promise.all(FEATURES.map(async (f) => { if (f.badge) out[f.key] = await f.badge(user, p); }));
  return out;
}

export async function featureJumps(user: CurrentUser, p: Portal) {
  return (await Promise.all(FEATURES.map((f) => f.jumps?.(user, p) ?? Promise.resolve([])))).flat();
}

export function decisionKind(kind: string) {
  for (const f of FEATURES) if (f.decisions?.[kind]) return f.decisions[kind];
  return null;
}
