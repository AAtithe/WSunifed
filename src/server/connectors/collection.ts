import "server-only";
import type { OrgRefs } from "../orgs";
import { ConnectorError, productEnv, productFetch } from "./http";

// Autonomous AP's invoice collection (backend/app/api/v1/collection.py). Every file that
// arrives goes into its existing intake pipeline (IntakeWorkflow), so a bill uploaded in WS
// One is read, coded and checked exactly as one emailed to the group's inbox.

export async function sendBillDocument(refs: OrgRefs, file: { name: string; type: string; bytes: Buffer }) {
  const env = productEnv("autoap");
  const base = process.env[env.url], key = process.env[env.key];
  if (!base || !key || !refs.autoapOrganisationId) throw new ConnectorError("autoap", null, "Not connected.");
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name);
  form.append("source", "ws-one");
  const url = new URL(`api/v1/organisations/${encodeURIComponent(refs.autoapOrganisationId)}/collection/documents`, base.endsWith("/") ? base : base + "/");
  const res = await fetch(url, { method: "POST", headers: env.header(key), body: form, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res) throw new ConnectorError("autoap", null, "Could not be reached.");
  if (!res.ok) throw new ConnectorError("autoap", res.status, `Answered ${res.status}.`);
  return (await res.json()) as { id: string };
}

export interface AutoApUploadLink { supplier_name: string; url: string; expires_on: string | null }

export async function liveUploadLinks(refs: OrgRefs): Promise<AutoApUploadLink[]> {
  const r = await productFetch<{ items: AutoApUploadLink[] }>("autoap", `/api/v1/organisations/${encodeURIComponent(refs.autoapOrganisationId ?? "")}/collection/upload-links`);
  return r.items;
}
