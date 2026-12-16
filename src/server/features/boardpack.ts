import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { orgSpec } from "../orgs";
import type { Portal } from "../portal/types";
import { store } from "../store";
import type { Feature } from "./types";
import { loadPack, SECTIONS, type BoardPack } from "./boardpack-data";

export const packFor = cache(async (orgId: string, p: Portal): Promise<BoardPack> => loadPack(orgSpec(orgId)!, p));

export const COMMENT_MAX = 2000;

export async function addComment(user: CurrentUser, p: Portal, section: string, text: string): Promise<string | null> {
  if (!user.caps.has("boardpack")) return "Your role does not see the board pack.";
  const t = text.trim();
  if (!t) return "Write a comment first.";
  if (t.length > COMMENT_MAX) return `Keep a comment under ${COMMENT_MAX.toLocaleString("en-GB")} characters.`;
  if (!SECTIONS.some((s) => s.key === section)) return "That is not a section of the pack.";
  const pack = await packFor(user.orgId, p);
  if (pack.approval) return "The pack is approved. Raise anything further at the next meeting.";
  await store().append({ orgId: user.orgId, kind: "comment", key: `boardpack:${pack.id}:${section}`, data: { text: t, section }, actor: { email: user.email, name: user.name } });
  return null;
}

export const feature: Feature = {
  key: "boardpack",
  async actions(user, p) {
    if (!user.caps.has("boardpack.approve")) return [];
    const pack = await packFor(user.orgId, p);
    if (pack.approval || pack.source.error) return [];
    return [{ id: "boardpack:" + pack.id, product: "insights", title: `Approve the ${pack.title.toLowerCase().replace("board pack, ", "")} board pack`, detail: `${pack.period}, for the board on 8 Dec`, amount: null, due: pack.meeting, href: "/board-pack", urgency: "soon" }];
  },
  async badge(user, p) {
    if (!user.caps.has("boardpack.approve")) return 0;
    const pack = await packFor(user.orgId, p);
    return pack.approval || pack.source.error ? 0 : 1;
  },
  async jumps(user) {
    return user.caps.has("boardpack") ? [{ label: "Board pack", href: "/board-pack", group: "Board" }] : [];
  },
  decisions: {
    boardpack: {
      cap: "boardpack.approve", product: "insights",
      async check(user, p, id) {
        const pack = await packFor(user.orgId, p);
        if (id !== pack.id) return "That is not the current board pack.";
        if (pack.source.error) return "The pack cannot be read just now, so it cannot be approved.";
        if (pack.approval) return `The pack was approved by ${pack.approval.by}.`;
        return null;
      },
    },
  },
};
