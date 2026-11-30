import "server-only";

// Who may sign in to WS One, and what each person opens.
// One identity, one role per organisation, and the role decides which products and
// actions the person sees. The role names follow Signal's access model
// (docs/access.md): owner, finance director, financial controller, general manager
// (site-scoped), payroll manager, read-only board member.
//
// Today the directory is the demo group plus anyone added through WS_ONE_DIRECTORY
// (JSON, same shape as PEOPLE). It moves to Postgres with the session store.

export type Role = "owner" | "finance" | "gm" | "payroll" | "board";

export type Capability =
  | "performance" | "payroll" | "payroll.approve" | "bills" | "bills.approve"
  | "books" | "books.lock" | "tax" | "tax.sign" | "documents" | "requests" | "people.manage";

const ROLE_CAPS: Record<Role, Capability[]> = {
  owner: ["performance", "payroll", "payroll.approve", "bills", "bills.approve", "books", "books.lock", "tax", "tax.sign", "documents", "requests", "people.manage"],
  finance: ["performance", "payroll", "payroll.approve", "bills", "bills.approve", "books", "books.lock", "tax", "documents", "requests"],
  gm: ["performance", "payroll", "bills", "bills.approve", "documents", "requests"],
  payroll: ["payroll", "payroll.approve", "documents", "requests"],
  board: ["performance", "books", "tax", "documents"],
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner and managing director",
  finance: "Finance director",
  gm: "General manager",
  payroll: "Payroll manager",
  board: "Board, read only",
};

export interface Person {
  email: string;
  name: string;
  role: Role;
  orgId: string;
  sites?: string[]; // set only for site-scoped roles: they see those sites alone
}

const PEOPLE: Person[] = [
  { email: "ceo@harbourvine.example", name: "Olivia Marsh", role: "owner", orgId: "hvg" },
  { email: "fd@harbourvine.example", name: "Daniel Okafor", role: "finance", orgId: "hvg" },
  { email: "gm.shoreditch@harbourvine.example", name: "Priya Shah", role: "gm", orgId: "hvg", sites: ["sho"] },
  { email: "payroll@harbourvine.example", name: "Ellie Turner", role: "payroll", orgId: "hvg" },
  { email: "board@harbourvine.example", name: "Marcus Hale", role: "board", orgId: "hvg" },
];

function extra(): Person[] {
  try {
    const raw = process.env.WS_ONE_DIRECTORY;
    return raw ? (JSON.parse(raw) as Person[]) : [];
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
