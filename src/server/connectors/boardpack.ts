import "server-only";
import type { OrgRefs } from "../orgs";
import { productFetch } from "./http";

// WS Insights board packs (core_board_pack: client_id, organisation_ids, fiscal_year,
// fiscal_period, status, layout and snapshot JSON, approval fields; src/lib/board-pack-*.ts).
// Read the latest pack for the group; approval goes through Insights' own approval flow.

export interface InsightsBoardPack {
  id: string | number; fiscal_year: number; fiscal_period: number; status: string;
  snapshot?: { sections?: { key: string; title: string; text?: string }[] };
  approved_by?: string | null; approved_at?: string | null;
}

export async function liveBoardPack(refs: OrgRefs): Promise<InsightsBoardPack | null> {
  const r = await productFetch<{ packs: InsightsBoardPack[] }>("insights", "/api/board-pack", { query: { client: refs.insightsClientId } });
  return r.packs[0] ?? null;
}

export async function sendBoardPackApproval(packId: string) {
  return productFetch("insights", `/api/board-pack/${encodeURIComponent(packId)}/approve`, { method: "POST", body: {} });
}
