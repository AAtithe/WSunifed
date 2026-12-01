import "server-only";

// Who may sign in to WS One, and what each person opens in each group.
// One identity; a role per group (a membership), as Signal models it (docs/access.md):
// owner, finance director, general manager (site-scoped), payroll manager, board (read only).
// Today the directory is the demo people plus WS_ONE_DIRECTORY (JSON, same shape as
// PEOPLE). It moves to WSOP's client record when that is connected (docs/integration.md).

export type Role = "owner" | "finance" | "gm" | "payroll" | "board";

export type Capability =
  | "performance" | "payroll" | "payroll.approve" | "bills" | "bills.approve" | "bills.upload"
  | "books" | "books.lock" | "tax" | "tax.sign" | "documents" | "requests" | "people.manage"
  | "cash" | "alerts.manage" | "benchmarks" | "pulse" | "menu" | "yearend" | "yearend.sign"
  | "budgets" | "boardpack" | "boardpack.approve" | "projects" | "engagement" | "ask";

const ALL: Capability[] = ["performance", "payroll", "payroll.approve", "bills", "bills.approve", "bills.upload", "books", "books.lock", "tax", "tax.sign", "documents", "requests", "people.manage", "cash", "alerts.manage", "benchmarks", "pulse", "menu", "yearend", "yearend.sign", "budgets", "boardpack", "boardpack.approve", "projects", "engagement", "ask"];

const ROLE_CAPS: Record<Role, Capability[]> = {
  owner: ALL,
  finance: ALL.filter((c) => !["tax.sign", "people.manage", "yearend.sign", "boardpack.approve"].includes(c)),
  gm: ["performance", "payroll", "bills", "bills.approve", "bills.upload", "documents", "requests", "pulse", "menu", "ask"],
  payroll: ["payroll", "payroll.approve", "documents", "requests", "ask"],
  board: ["performance", "books", "tax", "documents", "cash", "benchmarks", "pulse", "budgets", "boardpack", "boardpack.approve", "projects", "yearend", "ask"],
};

// Capabilities that change something: anyone holding one needs the authenticator when
// WS_ONE_REQUIRE_MFA is on (the default outside demonstration mode), as Signal requires.
export const DECIDING: Capability[] = ["payroll.approve", "bills.approve", "books.lock", "tax.sign", "yearend.sign", "boardpack.approve", "people.manage"];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner and managing director",
  finance: "Finance director",
  gm: "General manager",
  payroll: "Payroll manager",
  board: "Board, read only",
};

export interface Membership { orgId: string; role: Role; sites?: string[] }
export interface Person { email: string; name: string; memberships: Membership[] }

const PEOPLE: Person[] = [
  { email: "ceo@harbourvine.example", name: "Olivia Marsh", memberships: [{ orgId: "hvg", role: "owner" }, { orgId: "nti", role: "board" }] },
  { email: "fd@harbourvine.example", name: "Daniel Okafor", memberships: [{ orgId: "hvg", role: "finance" }] },
  { email: "gm.shoreditch@harbourvine.example", name: "Priya Shah", memberships: [{ orgId: "hvg", role: "gm", sites: ["sho"] }] },
  { email: "payroll@harbourvine.example", name: "Ellie Turner", memberships: [{ orgId: "hvg", role: "payroll" }] },
  { email: "board@harbourvine.example", name: "Marcus Hale", memberships: [{ orgId: "hvg", role: "board" }] },
  { email: "md@northgateinns.example", name: "Callum Firth", memberships: [{ orgId: "nti", role: "owner" }] },
];

type Legacy = { email: string; name: string; role: Role; orgId: string; sites?: string[] };
function extra(): Person[] {
  try {
    const raw = process.env.WS_ONE_DIRECTORY;
    if (!raw) return [];
    return (JSON.parse(raw) as (Person | Legacy)[]).map((p) => ("memberships" in p ? p : { email: p.email, name: p.name, memberships: [{ orgId: p.orgId, role: p.role, sites: p.sites }] }));
  } catch {
    return [];
  }
}

export function findPerson(email: string): Person | null {
  const e = email.trim().toLowerCase();
  return [...PEOPLE, ...extra()].find((p) => p.email.toLowerCase() === e) ?? null;
}

export const capsFor = (role: Role) => new Set(ROLE_CAPS[role]);
export const demoPeople = () => PEOPLE;
export const peopleIn = (orgId: string) => [...PEOPLE, ...extra()].filter((p) => p.memberships.some((m) => m.orgId === orgId));
