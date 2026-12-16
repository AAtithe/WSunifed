import "server-only";
import type { OrgRefs } from "../orgs";
import type { Thread } from "../portal/types";
import { productFetch, toPence } from "./http";

// WSOP (WilliamsStanleyCo/WSCIP, operations.williamsstanley.co): the firm's record of each
// client. Its client record, billing, proposals (rate card), e-signatures, surveys and
// requests already exist as screens; WS One needs them as a read API for one client,
// called with WSOP_API_URL and WSOP_API_TOKEN (separate from WSOP_SSO_KEYS, which only
// verifies staff sign-on). The paths below are the contract WS One proposes; WSOP adds
// them under /api/wsone, scoped to the client the token was issued for.
//   GET  /api/wsone/clients/{id}/engagement        services in scope and the letter
//   GET  /api/wsone/clients/{id}/invoices          WS invoices to the client
//   POST /api/wsone/clients/{id}/esignatures/{letterId}   sign the letter, as the person
//   POST /api/wsone/clients/{id}/surveys           a pack rating
//   GET  /api/wsone/clients/{id}/messages          threads with the client
//   POST /api/wsone/clients/{id}/messages          a reply or a new thread

export interface WsopService { code: string; name: string; service_line: string; recurs: "once" | "monthly" | "annual"; list_price: number | string | null; includes: string[] }
export interface WsopLetter { id: string; title: string; effective_from: string; sign_by: string; status: "draft" | "sent" | "signed"; changes?: string[] }
export interface WsopInvoice { number: string; issued: string; due: string; net: number | string; vat: number | string; total: number | string; status: "draft" | "sent" | "paid" | "overdue"; description?: string }
export interface WsopMessage { from_name: string; from_side: "ws" | "client"; sent_at: string; body: string }
export interface WsopThread { id: string; subject: string; resolved: boolean; messages: WsopMessage[] }

export interface Service { code: string; name: string; serviceLine: string; frequency: "once" | "monthly" | "annual"; price: number | null; includes: string[] }
export interface Letter { id: string; title: string; effectiveFrom: string; signBy: string; status: "sent" | "signed"; changes: string[] }
export interface WsInvoice { number: string; issued: string; due: string; net: number; vat: number; total: number; status: "paid" | "due" | "overdue"; description: string }

// A blank list price means the firm has not decided one (WSOP's rate card): kept as null, never nought.
export const mapService = (s: WsopService): Service => ({ code: s.code, name: s.name, serviceLine: s.service_line, frequency: s.recurs, price: s.list_price === null || s.list_price === "" ? null : toPence(s.list_price), includes: s.includes ?? [] });
export const mapLetter = (l: WsopLetter): Letter => ({ id: l.id, title: l.title, effectiveFrom: l.effective_from.slice(0, 10), signBy: l.sign_by.slice(0, 10), status: l.status === "signed" ? "signed" : "sent", changes: l.changes ?? [] });
export function mapInvoice(i: WsopInvoice): WsInvoice {
  const net = toPence(i.net), vat = toPence(i.vat), total = toPence(i.total);
  if (net + vat !== total) throw new Error(`WS invoice ${i.number} does not add up`);
  return { number: i.number, issued: i.issued.slice(0, 10), due: i.due.slice(0, 10), net, vat, total, status: i.status === "paid" ? "paid" : i.status === "overdue" ? "overdue" : "due", description: i.description ?? "" };
}
export function mapThread(t: WsopThread): Thread {
  const messages = t.messages.map((m) => ({ from: m.from_name, side: m.from_side === "ws" ? ("WS" as const) : ("CLIENT" as const), at: m.sent_at, text: m.body }));
  const last = messages.at(-1);
  return { id: t.id, subject: t.subject, status: t.resolved ? "resolved" : last?.side === "WS" ? "waiting_on_you" : "open", messages };
}

const client = (refs: OrgRefs) => {
  if (!refs.wsopClientId) throw new Error("This group has no WSOP client record.");
  return `/api/wsone/clients/${encodeURIComponent(refs.wsopClientId)}`;
};

export async function liveEngagement(refs: OrgRefs) {
  const [e, inv] = await Promise.all([
    productFetch<{ services: WsopService[]; letter: WsopLetter | null }>("wsop", `${client(refs)}/engagement`),
    productFetch<WsopInvoice[]>("wsop", `${client(refs)}/invoices`),
  ]);
  return { services: e.services.map(mapService), letter: e.letter ? mapLetter(e.letter) : null, invoices: inv.map(mapInvoice) };
}

export const signLetterLive = (refs: OrgRefs, letterId: string, signer: { email: string; name: string }) =>
  productFetch("wsop", `${client(refs)}/esignatures/${encodeURIComponent(letterId)}`, { method: "POST", body: { signer } });

export const sendRatingLive = (refs: OrgRefs, r: { pack: string; score: number; comment: string; email: string }) =>
  productFetch("wsop", `${client(refs)}/surveys`, { method: "POST", body: r });

export async function liveThreads(refs: OrgRefs): Promise<Thread[]> {
  return (await productFetch<WsopThread[]>("wsop", `${client(refs)}/messages`)).map(mapThread);
}

export const sendMessageLive = (refs: OrgRefs, m: { threadId?: string; subject?: string; body: string; email: string; name: string }) =>
  productFetch("wsop", `${client(refs)}/messages`, { method: "POST", body: m });
