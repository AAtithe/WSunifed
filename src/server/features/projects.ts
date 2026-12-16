import "server-only";
import type { CurrentUser } from "../auth";
import { ConnectorError, isConfigured } from "../connectors/http";
import { liveProject } from "../connectors/projects";
import { orgSpec } from "../orgs";
import { decisionsFor } from "../portal";
import { AS_AT } from "../portal/demo";
import type { Source } from "../portal/types";
import { applyVariations, buildProject, type Project } from "./projects-data";
import type { Feature } from "./types";
import { money } from "@/lib/format";

export interface ProjectView { source: Source; project: Project }

// Milestones and variations are the project team's; the money is Signal's once connected.
export async function loadProject(user: CurrentUser): Promise<ProjectView> {
  const spec = orgSpec(user.orgId);
  if (!spec) throw new Error("Unknown group");
  const project = applyVariations(buildProject(spec), await decisionsFor(user.orgId));
  if (!isConfigured("signal")) return { source: { product: "signal", live: false, asAt: AS_AT }, project };
  const asAt = new Date().toISOString();
  try {
    return { source: { product: "signal", live: true, asAt }, project: { ...project, ...(await liveProject(spec.refs, project.code)) } };
  } catch (e) {
    return { source: { product: "signal", live: true, asAt, error: e instanceof ConnectorError ? e.message : "Could not be read." }, project: { ...project, capital: [], preOpening: [] } };
  }
}

const open = (p: Project, decided: Map<string, { state: string }>) => p.variations.filter((v) => !decided.get("variation:" + v.id));

export const feature: Feature = {
  key: "projects",
  async actions(user) {
    if (!user.caps.has("projects") || !user.caps.has("books.lock")) return [];
    const spec = orgSpec(user.orgId);
    if (!spec) return [];
    const p = buildProject(spec);
    return open(p, await decisionsFor(user.orgId)).map((v) => ({
      id: "variation:" + v.id, product: "signal" as const, title: `Approve a variation on ${p.name.split(":")[0]}`,
      detail: `${v.category}, ${money(v.amount)} from the contingency`, amount: v.amount, due: null, href: "/projects#variations", urgency: "soon" as const,
    }));
  },
  async badge(user) {
    if (!user.caps.has("books.lock")) return 0;
    const spec = orgSpec(user.orgId);
    return spec ? open(buildProject(spec), await decisionsFor(user.orgId)).length : 0;
  },
  async jumps(user) {
    const spec = orgSpec(user.orgId);
    if (!spec || !user.caps.has("projects")) return [];
    const p = buildProject(spec);
    return [{ label: p.name, href: "/projects", group: "New sites" }, ...p.milestones.map((m) => ({ label: `${m.label} (${p.name.split(":")[0]})`, href: "/projects#milestones", group: "Milestone" }))];
  },
  decisions: {
    variation: {
      cap: "books.lock", product: "signal",
      async check(user, _p, id, decided) {
        const spec = orgSpec(user.orgId);
        const v = spec ? buildProject(spec).variations.find((x) => x.id === id) : undefined;
        if (!v) return "That variation is not one of yours.";
        if (decided.get("variation:" + id)) return "That variation has already been decided.";
        return null;
      },
    },
  },
};
