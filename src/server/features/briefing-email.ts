import "server-only";
import type { CurrentUser } from "../auth";
import { capsFor, findPerson } from "../directory";
import { orgSpec } from "../orgs";
import { newId, seal, unseal } from "../session";
import type { Action, Portal } from "../portal/types";
import { compact, date, day, delta, money, pct, signed } from "@/lib/format";

// The Monday briefing: last week in three lines, what needs you with one button each,
// and the close date. Built in the house email layout (auto-ap's brand_layout.py): navy
// header naming the part of the service, the coral rule, a white body, a details card, and
// a footer saying why this person got it and how to stop. Tables and inline styles only,
// because Outlook and Gmail render nothing else reliably. Everything typed by a person or
// read from a product is escaped.

const C = { navy: "#003359", mid: "#1A5F88", coral: "#EE8176", ink: "#333333", muted: "#6b7280", line: "#D9DEE3", bg: "#F2F4F6", tint: "#eef2fa" };
const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,'Helvetica Neue',Roboto,Calibri,Arial,sans-serif";

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const appUrl = () => (process.env.APP_URL || "https://one.williamsstanley.co").replace(/\/$/, "");

// --- approve-from-email links ---
// Signed (seal), single use (store().spend on ref), 48 hours, and bound to one person,
// one group and one decision. Only decisions that are safe to make from an inbox are offered:
// a pay run and a tronc distribution, each already checked by the WS payroll team.

export const LINK_HOURS = 48;
export const EMAIL_DECIDABLE = ["payrun", "tronc"] as const;

export interface ApproveClaims { ref: string; org: string; email: string; target: string; decision: "approved"; exp: number }

export function approveToken(org: string, email: string, target: string, now = Date.now()): string {
  return seal<ApproveClaims>({ ref: newId(), org, email: email.toLowerCase(), target, decision: "approved", exp: now + LINK_HOURS * 3_600_000 });
}

export function readApproveToken(token: string, now = Date.now()): ApproveClaims | null {
  const c = unseal<ApproveClaims>(token);
  if (!c || c.exp < now || c.decision !== "approved") return null;
  if (!EMAIL_DECIDABLE.includes(c.target.split(":")[0] as (typeof EMAIL_DECIDABLE)[number])) return null;
  return c;
}

// The person as they are in that group, built from the directory rather than a session.
export function userFor(email: string, orgId: string): CurrentUser | null {
  const p = findPerson(email);
  const m = p?.memberships.find((x) => x.orgId === orgId);
  if (!p || !m) return null;
  return { email: p.email, name: p.name, side: "CLIENT", role: m.role, orgId, orgs: p.memberships.map((x) => ({ id: x.orgId, name: orgSpec(x.orgId)?.name ?? x.orgId, role: x.role })), sites: m.sites ?? null, caps: capsFor(m.role), mfaVerified: false };
}

// --- the email ---

export interface Briefing { subject: string; preheader: string; html: string; text: string }

function addWorkingDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  let left = n;
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0) left--; }
  return d.toISOString().slice(0, 10);
}

export function lastWeekLines(user: CurrentUser, p: Portal): string[] {
  const out: string[] = [];
  const t = p.performance.trend, s = p.performance.sites;
  if (user.caps.has("performance") && t.length && s.length) {
    const w = t[t.length - 1];
    const sales = s.reduce((a, x) => a + x.sales, 0);
    const avg = (k: "gpPct" | "labourPct") => s.reduce((a, x) => a + x[k] * x.sales, 0) / Math.max(1, sales);
    const ahead = s.filter((x) => x.sales >= x.budget).length;
    out.push(`Sales were ${money(w.sales)}, ${signed(delta(w.sales, w.budget))} on budget${s.length > 1 ? `, with ${ahead} of ${s.length} sites on or above plan` : ""}.`);
    out.push(`Gross profit was ${pct(avg("gpPct"))} and labour ${pct(avg("labourPct"))} of sales.`);
  }
  if (user.caps.has("books") && p.books.cash.length) out.push(`Cash in the bank stands at ${compact(p.books.cash.reduce((a, c) => a + c.balance, 0))}.`);
  else if (user.caps.has("payroll") && p.payroll.runs.length) { const r = p.payroll.runs[0]; out.push(`The latest pay run, ${r.label}, pays ${r.employees} people ${money(r.net)} on ${date(r.payDate)}.`); }
  return out.slice(0, 3);
}

export function buildBriefing(user: CurrentUser, p: Portal, acts: Action[], opts: { base?: string; now?: number; today?: string } = {}): Briefing {
  const base = (opts.base ?? appUrl()).replace(/\/$/, "");
  const today = opts.today ?? "2026-11-30";
  const first = user.name.split(" ")[0] || "";
  const lines = lastWeekLines(user, p);
  const close = p.books.close;
  const packDay = addWorkingDays(close.startsOn, close.lastPackDay - 1);
  const team = p.org.team[0];

  const buttons = acts.map((a) => {
    const kind = a.id.split(":")[0];
    const direct = (EMAIL_DECIDABLE as readonly string[]).includes(kind) && user.side === "CLIENT";
    const href = direct ? `${base}/approve/${approveToken(user.orgId, user.email, a.id, opts.now)}` : `${base}${a.href}`;
    return { a, href, label: direct ? "Approve" : "Open" };
  });

  const subject = acts.length ? `${p.org.name}: ${acts.length} thing${acts.length === 1 ? "" : "s"} need${acts.length === 1 ? "s" : ""} you this week` : `${p.org.name}: your week ahead`;
  const preheader = lines[0] ?? (acts.length ? acts[0].title : "Nothing is waiting on you.");

  const p_ = (html: string, extra = "") => `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.55;color:${C.ink};${extra}">${html}</p>`;
  const h2 = (text: string) => `<p style="margin:22px 0 10px;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${C.mid};">${esc(text)}</p>`;

  const actionRows = buttons.map(({ a, href, label }) => `
<tr><td style="padding:12px 0;border-bottom:1px solid ${C.line};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${FONT};vertical-align:middle;">
      <div style="font-size:15px;font-weight:700;color:${C.navy};">${esc(a.title)}</div>
      <div style="font-size:13px;color:${C.muted};margin-top:2px;">${esc(a.detail)}${a.amount !== null ? ` &middot; ${esc(money(a.amount))}` : ""}${a.due ? ` &middot; due ${esc(date(a.due))}` : ""}</div>
    </td>
    <td align="right" style="vertical-align:middle;padding-left:12px;white-space:nowrap;">
      <a href="${esc(href)}" style="display:inline-block;background:${label === "Approve" ? C.navy : "#ffffff"};color:${label === "Approve" ? "#ffffff" : C.navy};border:1px solid ${C.navy};border-radius:7px;padding:9px 16px;font-family:${FONT};font-size:13px;font-weight:700;text-decoration:none;">${label}</a>
    </td>
  </tr></table>
</td></tr>`).join("");

  const details = [
    ["Group", p.org.name],
    ["Week ending", date(p.performance.weekEnding)],
    [`The ${close.period} close`, `starts ${day(close.startsOn)} ${date(close.startsOn, false)}`],
    ["Your pack", `day ${close.lastPackDay}, ${day(packDay)} ${date(packDay, false)}`],
    ...(team ? [["Your client director", team.name]] : []),
  ].map(([k, v]) => `<tr><td style="padding:6px 0;font-family:${FONT};font-size:13px;color:${C.muted};width:45%;">${esc(k)}</td><td style="padding:6px 0;font-family:${FONT};font-size:13px;color:${C.navy};font-weight:600;">${esc(v)}</td></tr>`).join("");

  const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;">
  <tr><td style="background:${C.navy};padding:22px 28px;">
    <div style="font-family:${FONT};font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#8CAEC0;font-weight:700;">Williams, Stanley &amp; Co</div>
    <div style="font-family:${FONT};font-size:20px;color:#ffffff;font-weight:700;margin-top:4px;">WS One &middot; Monday briefing</div>
  </td></tr>
  <tr><td style="height:3px;background:${C.coral};line-height:3px;font-size:0;">&nbsp;</td></tr>
  <tr><td style="padding:28px 28px 8px;">
    <h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;color:${C.navy};">${esc(acts.length ? "This week at a glance" : "A quiet week ahead")}</h1>
    ${p_(first ? `Hi ${esc(first)},` : "Hello,")}
    ${lines.length ? h2("Last week") + lines.map((l) => p_(esc(l), "margin-bottom:6px;")).join("") : ""}
    ${h2("What needs you")}
    ${acts.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${actionRows}</table>` : p_("Nothing is waiting on you. We will email you the moment something is.")}
    ${buttons.some((b) => b.label === "Approve") ? `<p style="margin:10px 0 0;font-family:${FONT};font-size:12px;color:${C.muted};">Approve opens a page that shows exactly what you are approving before anything happens. Each button works once and lasts ${LINK_HOURS} hours.</p>` : ""}
    ${h2("The week ahead")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.tint};border-radius:8px;"><tr><td style="padding:12px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${details}</table></td></tr></table>
    <p style="margin:24px 0 14px;"><a href="${esc(base)}/" style="display:inline-block;background:${C.navy};color:#ffffff;border-radius:7px;padding:11px 20px;font-family:${FONT};font-size:14px;font-weight:700;text-decoration:none;">Open WS One</a></p>
    <p style="margin:0 0 20px;font-family:${FONT};font-size:12px;color:${C.muted};">If the button does not work, copy this address: ${esc(base)}/</p>
    ${p_("The Williams, Stanley &amp; Co team", "margin-bottom:24px;")}
  </td></tr>
  <tr><td style="background:${C.bg};padding:16px 28px;border-top:1px solid ${C.line};font-family:${FONT};font-size:11.5px;line-height:1.55;color:${C.muted};">
    You get this because you have a WS One account at ${esc(p.org.name)}. It comes every Monday morning. To stop it, reply to this email or ask ${esc(team?.name ?? "your client director")}, and we will switch it off.<br>Williams, Stanley &amp; Co, accountants for hospitality, London.
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    "WS One, Monday briefing",
    p.org.name,
    "",
    first ? `Hi ${first},` : "Hello,",
    "",
    ...(lines.length ? ["LAST WEEK", ...lines, ""] : []),
    "WHAT NEEDS YOU",
    ...(buttons.length ? buttons.flatMap(({ a, href, label }) => [`- ${a.title}: ${a.detail}${a.amount !== null ? `, ${money(a.amount)}` : ""}${a.due ? `, due ${date(a.due)}` : ""}`, `  ${label}: ${href}`]) : ["Nothing is waiting on you."]),
    "",
    "THE WEEK AHEAD",
    `The ${close.period} close starts ${day(close.startsOn)} ${date(close.startsOn, false)}. Your pack: day ${close.lastPackDay}, ${day(packDay)} ${date(packDay, false)}.`,
    "",
    `Open WS One: ${base}/`,
    "",
    "The Williams, Stanley & Co team",
    "",
    `You get this because you have a WS One account at ${p.org.name}. It comes every Monday morning. To stop it, reply or ask ${team?.name ?? "your client director"}.`,
  ].join("\n");

  return { subject, preheader, html, text };
}

// Sends through Resend when RESEND_API_KEY is set; otherwise reports it was not sent.
export async function sendBriefing(to: string, b: Briefing): Promise<{ sent: boolean; why?: string }> {
  if (!process.env.RESEND_API_KEY) return { sent: false, why: "Email is not set up here (RESEND_API_KEY)." };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "WS One <one@williamsstanley.co>", to, subject: b.subject, html: b.html, text: b.text }),
      signal: AbortSignal.timeout(10_000),
    });
    return r.ok ? { sent: true } : { sent: false, why: `The mail service answered ${r.status}.` };
  } catch {
    return { sent: false, why: "The mail service could not be reached." };
  }
}
