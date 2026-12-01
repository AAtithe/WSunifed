import "server-only";
import type { OrgRefs } from "../orgs";
import type { ProjectLine } from "../features/projects-data";
import { productFetch } from "./http";

// Signal's projects (WilliamsStanleyCo/Signal lib/projects.js, api/projects.js).
//   GET /api/projects?code=<project code>&entity=<entity>
// A project's figures are the ledger lines carrying its tracking code; its budget is the
// approved version held in Signal. Money arrives in minor units. Commitments are auto-ap's
// purchase orders carrying the project, empty until they reach Signal (AGENTS.md).
// Pre-opening lines are flagged by Signal's lineKind; capital lines carry their asset class.

export interface SignalProject {
  code: string; name: string;
  budget?: { version: number; status: string; lines: { category: string; kind: "capital" | "preopening"; amount: number }[] };
  actuals?: { category: string; kind: "capital" | "preopening"; amount: number }[];
  commitments?: { category: string; amount: number }[];
}

export function mapProject(p: SignalProject): { capital: ProjectLine[]; preOpening: ProjectLine[] } {
  const by = (kind: "capital" | "preopening") => {
    const cats = new Map<string, ProjectLine>();
    const get = (c: string) => cats.get(c) ?? (cats.set(c, { category: c, budget: 0, committed: 0, spent: 0 }), cats.get(c)!);
    for (const l of p.budget?.lines ?? []) if (l.kind === kind) get(l.category).budget += l.amount;
    for (const l of p.actuals ?? []) if (l.kind === kind) get(l.category).spent += l.amount;
    for (const l of p.commitments ?? []) if (cats.has(l.category)) get(l.category).committed += l.amount;
    // Spent is committed too: a line cannot have spent more than it has committed.
    for (const l of cats.values()) l.committed = Math.max(l.committed, l.spent);
    return [...cats.values()];
  };
  return { capital: by("capital"), preOpening: by("preopening") };
}

export async function liveProject(refs: OrgRefs, code: string) {
  return mapProject(await productFetch<SignalProject>("signal", "/api/projects", { query: { code, entity: refs.signalEntity } }));
}
