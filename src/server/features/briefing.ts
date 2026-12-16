import "server-only";
import type { CurrentUser } from "../auth";
import { peopleIn } from "../directory";
import { ORGS } from "../orgs";
import { actionsFor, getPortal } from "../portal";
import { store } from "../store";
import type { Feature } from "./types";
import { buildBriefing, sendBriefing, userFor } from "./briefing-email";

// The Monday briefing (briefing-email.ts builds it). The weekly job sends one to every
// client person in every group, each with their own role's view.
export const feature: Feature = {
  key: "briefing",
  async jumps() {
    return [{ label: "Preview your Monday briefing", href: "/briefing", group: "Briefing" }];
  },
};

export async function briefingFor(user: CurrentUser, base?: string) {
  const p = await getPortal(user);
  return buildBriefing(user, p, actionsFor(user, p), { base });
}

export async function sendWeekly(): Promise<{ to: string; org: string; sent: boolean; why?: string }[]> {
  const out: { to: string; org: string; sent: boolean; why?: string }[] = [];
  for (const o of ORGS) {
    for (const person of peopleIn(o.id)) {
      const user = userFor(person.email, o.id);
      if (!user) continue;
      const b = await briefingFor(user);
      const r = await sendBriefing(user.email, b);
      await store().append({ orgId: o.id, kind: "briefing", key: user.email, data: { subject: b.subject, sent: r.sent, why: r.why ?? null, by: "weekly" }, actor: null });
      out.push({ to: user.email, org: o.id, ...r });
    }
  }
  return out;
}
