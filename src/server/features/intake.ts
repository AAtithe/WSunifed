import "server-only";
import { createHash } from "node:crypto";
import type { CurrentUser } from "../auth";
import { sendBillDocument, liveUploadLinks } from "../connectors/collection";
import { ConnectorError } from "../connectors/http";
import { orgSpec } from "../orgs";
import { isLive } from "../portal/products";
import type { Portal } from "../portal/types";
import { newId, seal } from "../session";
import { store, type StoredFile } from "../store";
import type { Feature } from "./types";

// Bill intake: a bill uploaded here, emailed to the group's address, or sent by a supplier
// through their own link, all go into Autonomous AP's intake pipeline (when connected) and
// come back as bills to approve. In demonstration mode they are kept here, queued.

// Vercel takes request bodies up to about 4.5 MB. Larger files need a direct upload to
// storage (TODO.md), so the limit says 4 MB rather than failing at the platform.
export const UPLOAD_LIMIT = 4 * 1024 * 1024;

const KINDS = {
  pdf: { types: ["application/pdf"], ext: ["pdf"], label: "PDF" },
  image: { types: ["image/jpeg", "image/png", "image/webp", "image/heic"], ext: ["jpg", "jpeg", "png", "webp", "heic"], label: "a photo" },
  sheet: { types: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "text/csv"], ext: ["xlsx", "xls", "csv"], label: "a spreadsheet" },
} as const;
type Kind = keyof typeof KINDS;
export const ALLOWED: Record<"bill" | "yearend", Kind[]> = { bill: ["pdf", "image"], yearend: ["pdf", "image", "sheet"] };

// What the bytes are, from their first bytes: a file is judged by its content, never by the
// name or type the browser claims.
export function sniff(b: Buffer): Kind | null {
  const head = (n: number) => b.subarray(0, n);
  if (head(5).toString("latin1") === "%PDF-") return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image";
  if (head(8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image";
  if (head(4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image";
  if (b.subarray(4, 8).toString("latin1") === "ftyp" && /^(heic|heix|mif1)/.test(b.subarray(8, 12).toString("latin1"))) return "image";
  if (head(4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return "sheet"; // xlsx is a zip
  if (head(4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return "sheet"; // xls
  const text = b.subarray(0, 4096);
  if (b.length && !text.includes(0) && /[,;\t]/.test(text.toString("utf8"))) return "sheet"; // csv
  return null;
}

export function checkFile(f: { name: string; size: number; bytes: Buffer }, purpose: "bill" | "yearend"): string | null {
  const allowed = ALLOWED[purpose];
  const words = allowed.map((k) => KINDS[k].label).join(purpose === "bill" ? " or " : ", ");
  if (!f.size) return "That file is empty.";
  if (f.size > UPLOAD_LIMIT) return `That file is ${(f.size / 1048576).toFixed(1)} MB. The limit is 4 MB.`;
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  const kind = sniff(f.bytes);
  if (!kind || !allowed.includes(kind) || !(KINDS[kind].ext as readonly string[]).includes(ext)) return `Send ${words}. That file is not one.`;
  return null;
}

export const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const safeName = (n: string) => n.replace(/[^\w.\- ()]/g, "_").slice(0, 120) || "file";
const typeOf = (name: string, kind: Kind) => {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", xlsx: KINDS.sheet.types[0], xls: KINDS.sheet.types[1], csv: "text/csv" } as Record<string, string>)[ext] ?? (kind === "pdf" ? "application/pdf" : "application/octet-stream");
};

// Keep a file for a purpose: checked, refused if the same bytes are already here, recorded.
export async function keepFile(user: CurrentUser, purpose: "bill" | "yearend", ref: string, file: { name: string; bytes: Buffer }): Promise<{ ok: true; file: StoredFile } | { ok: false; error: string }> {
  const name = safeName(file.name);
  const why = checkFile({ name, size: file.bytes.length, bytes: file.bytes }, purpose);
  if (why) return { ok: false, error: why };
  const hash = sha256(file.bytes);
  const twin = (await store().listFiles(user.orgId, purpose)).find((f) => f.sha256 === hash);
  if (twin) return { ok: false, error: `We already have that file: ${twin.name}, received ${twin.at.slice(0, 10)}.` };
  const kept = await store().putFile({ id: newId(12), orgId: user.orgId, purpose, ref, name, type: typeOf(name, sniff(file.bytes)!), size: file.bytes.length, sha256: hash, byEmail: user.email, bytes: file.bytes });
  await store().append({ orgId: user.orgId, kind: "upload", key: `${purpose}:${kept.id}`, data: { name, size: kept.size, sha256: hash, ref }, actor: { email: user.email, name: user.name } });
  return { ok: true, file: kept };
}

export async function receiveBill(user: CurrentUser, file: { name: string; bytes: Buffer }): Promise<{ ok: boolean; message: string }> {
  if (!user.caps.has("bills.upload")) return { ok: false, message: "Your role cannot send bills in. Ask your owner to change it." };
  if (user.side === "WS") return { ok: false, message: "Staff send bills through Autonomous AP." };
  const r = await keepFile(user, "bill", "", file);
  if (!r.ok) return { ok: false, message: r.error };
  if (isLive("autoap")) {
    try {
      const sent = await sendBillDocument(orgSpec(user.orgId)!.refs, { name: r.file.name, type: r.file.type, bytes: file.bytes });
      await store().append({ orgId: user.orgId, kind: "intake", key: r.file.id, data: { state: "sent", autoapId: sent.id }, actor: null });
      return { ok: true, message: `${r.file.name} is with Autonomous AP. It will appear in the list once it is read and coded.` };
    } catch (e) {
      await store().append({ orgId: user.orgId, kind: "intake", key: r.file.id, data: { state: "failed", why: e instanceof ConnectorError ? e.message : "error" }, actor: null });
      return { ok: false, message: "We kept the file, but Autonomous AP did not take it. Your accountant has been told." };
    }
  }
  return { ok: true, message: `${r.file.name} received. It is queued to be read and coded.` };
}

export interface Upload extends StoredFile { state: "queued" | "sent" | "failed" | "read" }

export async function recentUploads(orgId: string): Promise<Upload[]> {
  const [files, states] = await Promise.all([store().listFiles(orgId, "bill"), store().events<{ state: Upload["state"] }>({ orgId, kinds: ["intake"], limit: 500 })]);
  const latest = new Map<string, Upload["state"]>();
  for (const e of states) if (!latest.has(e.key)) latest.set(e.key, e.data.state);
  return files.slice(0, 20).map((f) => ({ ...f, state: latest.get(f.id) ?? "queued" }));
}

export const forwardingAddress = (orgId: string) => `bills+${orgId}@in.williamsstanley.co`;

export interface SupplierLink { supplier: string; url: string; live: boolean }

// A supplier's own upload page. Live, Autonomous AP issues and keeps these; in demonstration
// they are signed here so they cannot be guessed or edited.
export async function supplierLinks(user: CurrentUser, p: Portal): Promise<SupplierLink[]> {
  if (isLive("autoap")) {
    try {
      return (await liveUploadLinks(orgSpec(user.orgId)!.refs)).map((l) => ({ supplier: l.supplier_name, url: l.url, live: true }));
    } catch { return []; }
  }
  const names = [...new Set([...p.bills.topSuppliers.map((s) => s.name), ...p.bills.items.map((b) => b.supplier)])].sort();
  return names.map((supplier) => ({ supplier, live: false, url: `https://ap.williamsstanley.co/upload/${seal({ o: user.orgId, s: supplier, v: 1 })}` }));
}

export const feature: Feature = {
  key: "intake",
  async badge(user) {
    if (!user.caps.has("bills.upload")) return 0;
    return (await recentUploads(user.orgId)).filter((u) => u.state === "queued" || u.state === "failed").length;
  },
};
